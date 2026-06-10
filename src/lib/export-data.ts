import { db } from "@/db";
import { transactions, categories, merchants } from "@/db/schema";
import { eq, and, gte, lte, ne, sql } from "drizzle-orm";

export interface CategoryLine {
  categoryName: string | null;
  type: string;
  total: number;
  count: number;
}

export interface YearSummary {
  year: string;
  totalIncome: number;
  totalExpenses: number;
  netProfit: number;
  transactionCount: number;
  incomeCategories: CategoryLine[];
  expenseCategories: CategoryLine[];
  byMonth: Array<{ month: string; income: number; expenses: number; net: number }>;
}

export interface ExportTransaction {
  date: string;
  description: string;
  categoryName: string | null;
  categoryType: string | null;
  type: string;
  amount: number;
  signedAmount: number;
  isRefund: boolean;
  source: string;
  merchantName: string | null;
  merchantDomain: string | null;
  status: string;
  kind: string | null;
  notes: string | null;
}

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/**
 * Income & expense summary for a year, broken down by category and by month.
 * Excludes failed transactions (matches the on-screen Balance Sheet).
 */
export async function getYearSummary(year: string): Promise<YearSummary> {
  const dateFilter = and(
    gte(transactions.date, `${year}-01-01`),
    lte(transactions.date, `${year}-12-31`),
    ne(transactions.status, "failed")
  );

  const byCategory = await db
    .select({
      categoryName: categories.name,
      type: transactions.type,
      total: sql<number>`SUM(${transactions.amount})`,
      count: sql<number>`COUNT(*)`,
    })
    .from(transactions)
    .leftJoin(categories, eq(transactions.categoryId, categories.id))
    .where(dateFilter)
    .groupBy(transactions.categoryId, transactions.type);

  const byMonthRows = await db
    .select({
      month: sql<string>`SUBSTR(${transactions.date}, 1, 7)`,
      type: transactions.type,
      total: sql<number>`SUM(${transactions.amount})`,
    })
    .from(transactions)
    .where(dateFilter)
    .groupBy(sql`SUBSTR(${transactions.date}, 1, 7)`, transactions.type)
    .orderBy(sql`SUBSTR(${transactions.date}, 1, 7)`);

  const incomeCategories = byCategory
    .filter((c) => c.type === "income")
    .sort((a, b) => b.total - a.total);
  const expenseCategories = byCategory
    .filter((c) => c.type === "expense")
    .sort((a, b) => b.total - a.total);

  const totalIncome = incomeCategories.reduce((s, c) => s + c.total, 0);
  const totalExpenses = expenseCategories.reduce((s, c) => s + c.total, 0);
  const transactionCount = byCategory.reduce((s, c) => s + c.count, 0);

  // Build a full 12-month breakdown so every month appears in the P&L.
  const byMonth = Array.from({ length: 12 }, (_, i) => {
    const key = `${year}-${String(i + 1).padStart(2, "0")}`;
    const income = byMonthRows.find((r) => r.month === key && r.type === "income")?.total || 0;
    const expenses = byMonthRows.find((r) => r.month === key && r.type === "expense")?.total || 0;
    return { month: MONTH_NAMES[i], income, expenses, net: income - expenses };
  });

  return {
    year,
    totalIncome,
    totalExpenses,
    netProfit: totalIncome - totalExpenses,
    transactionCount,
    incomeCategories,
    expenseCategories,
    byMonth,
  };
}

/**
 * Full transaction list for a year, with category, merchant, refund flag, etc.
 * Excludes failed transactions.
 */
export async function getYearTransactions(year: string): Promise<ExportTransaction[]> {
  const rows = await db
    .select({
      date: transactions.date,
      description: transactions.description,
      amount: transactions.amount,
      type: transactions.type,
      categoryName: categories.name,
      categoryType: categories.type,
      source: transactions.source,
      merchantName: merchants.name,
      merchantDomain: transactions.merchantDomain,
      status: transactions.status,
      kind: transactions.kind,
      notes: transactions.notes,
    })
    .from(transactions)
    .leftJoin(categories, eq(transactions.categoryId, categories.id))
    .leftJoin(merchants, eq(transactions.merchantId, merchants.id))
    .where(
      and(
        gte(transactions.date, `${year}-01-01`),
        lte(transactions.date, `${year}-12-31`),
        ne(transactions.status, "failed")
      )
    )
    .orderBy(sql`${transactions.date} ASC`);

  return rows.map((r) => ({
    date: r.date,
    description: r.description,
    categoryName: r.categoryName,
    categoryType: r.categoryType,
    type: r.type,
    amount: r.amount,
    signedAmount: r.type === "income" ? r.amount : -r.amount,
    isRefund: (r.categoryName || "").toLowerCase() === "refunds",
    source: r.source,
    merchantName: r.merchantName,
    merchantDomain: r.merchantDomain,
    status: r.status,
    kind: r.kind,
    notes: r.notes,
  }));
}
