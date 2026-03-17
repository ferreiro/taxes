import { tool } from "ai";
import { z } from "zod/v4";
import { db } from "@/db";
import { transactions, categories, merchants } from "@/db/schema";
import { eq, and, gte, lte, sql, like, or } from "drizzle-orm";

function buildDateFilter(startDate: string, endDate: string) {
  return and(gte(transactions.date, startDate), lte(transactions.date, endDate));
}

function buildMonthRange(year: string, month?: string) {
  if (month) {
    const m = month.padStart(2, "0");
    const startDate = `${year}-${m}-01`;
    const nextMonth = parseInt(m) === 12 ? 1 : parseInt(m) + 1;
    const nextYear = parseInt(m) === 12 ? parseInt(year) + 1 : parseInt(year);
    const endDate = `${nextYear}-${String(nextMonth).padStart(2, "0")}-01`;
    return {
      filter: and(gte(transactions.date, startDate), sql`${transactions.date} < ${endDate}`),
    };
  }
  return {
    filter: buildDateFilter(`${year}-01-01`, `${year}-12-31`),
  };
}

export const chatTools = {
  getTransactionSummary: tool({
    description: "Get financial summary (total income, expenses, net profit) for a given year and optional month",
    inputSchema: z.object({
      year: z.string().describe("Year, e.g. '2025'"),
      month: z.string().optional().describe("Month 01-12, omit for full year"),
    }),
    execute: async ({ year, month }) => {
      const { filter } = buildMonthRange(year, month);

      const totals = await db
        .select({
          type: transactions.type,
          total: sql<number>`SUM(${transactions.amount})`,
          count: sql<number>`COUNT(*)`,
        })
        .from(transactions)
        .where(filter)
        .groupBy(transactions.type);

      const income = totals.find((t) => t.type === "income");
      const expense = totals.find((t) => t.type === "expense");
      const totalIncome = income?.total || 0;
      const totalExpenses = expense?.total || 0;

      return {
        year,
        month: month || "all",
        totalIncome,
        totalExpenses,
        netProfit: totalIncome - totalExpenses,
        incomeCount: income?.count || 0,
        expenseCount: expense?.count || 0,
      };
    },
  }),

  searchTransactions: tool({
    description: "Search transactions by merchant name, category, date range, amount range, or type. Returns up to 20 results.",
    inputSchema: z.object({
      merchantName: z.string().optional().describe("Merchant or description to search (partial match)"),
      categoryName: z.string().optional().describe("Category name to filter by"),
      startDate: z.string().optional().describe("Start date YYYY-MM-DD"),
      endDate: z.string().optional().describe("End date YYYY-MM-DD"),
      minAmount: z.number().optional().describe("Minimum amount"),
      maxAmount: z.number().optional().describe("Maximum amount"),
      type: z.enum(["income", "expense"]).optional(),
      limit: z.number().optional().describe("Max results, default 20"),
    }),
    execute: async ({ merchantName, categoryName, startDate, endDate, minAmount, maxAmount, type, limit }) => {
      const conditions = [];

      if (merchantName) {
        conditions.push(
          or(
            like(transactions.description, `%${merchantName}%`),
            like(merchants.name, `%${merchantName}%`)
          )
        );
      }
      if (categoryName) {
        conditions.push(like(categories.name, `%${categoryName}%`));
      }
      if (startDate) conditions.push(gte(transactions.date, startDate));
      if (endDate) conditions.push(lte(transactions.date, endDate));
      if (minAmount !== undefined) conditions.push(gte(transactions.amount, minAmount));
      if (maxAmount !== undefined) conditions.push(lte(transactions.amount, maxAmount));
      if (type) conditions.push(eq(transactions.type, type));

      const results = await db
        .select({
          id: transactions.id,
          date: transactions.date,
          description: transactions.description,
          amount: transactions.amount,
          type: transactions.type,
          categoryName: categories.name,
          merchantName: merchants.name,
          merchantNotes: merchants.notes,
        })
        .from(transactions)
        .leftJoin(categories, eq(transactions.categoryId, categories.id))
        .leftJoin(merchants, eq(transactions.merchantId, merchants.id))
        .where(conditions.length > 0 ? and(...conditions) : undefined)
        .orderBy(sql`${transactions.date} DESC`)
        .limit(limit || 20);

      return { count: results.length, transactions: results };
    },
  }),

  getCategoryBreakdown: tool({
    description: "Get spending breakdown by category for a given period",
    inputSchema: z.object({
      year: z.string().describe("Year, e.g. '2025'"),
      month: z.string().optional().describe("Month 01-12, omit for full year"),
      type: z.enum(["income", "expense"]).optional().describe("Filter by type, default is all"),
    }),
    execute: async ({ year, month, type }) => {
      const { filter } = buildMonthRange(year, month);
      const conditions = [filter];
      if (type) conditions.push(eq(transactions.type, type));

      const results = await db
        .select({
          categoryName: categories.name,
          type: transactions.type,
          total: sql<number>`SUM(${transactions.amount})`,
          count: sql<number>`COUNT(*)`,
        })
        .from(transactions)
        .leftJoin(categories, eq(transactions.categoryId, categories.id))
        .where(and(...conditions))
        .groupBy(transactions.categoryId, transactions.type)
        .orderBy(sql`SUM(${transactions.amount}) DESC`);

      const grandTotal = results.reduce((sum, r) => sum + r.total, 0);
      return {
        categories: results.map((r) => ({
          ...r,
          categoryName: r.categoryName || "Uncategorized",
          percentage: grandTotal > 0 ? Math.round((r.total / grandTotal) * 100) : 0,
        })),
        grandTotal,
      };
    },
  }),

  getTopMerchants: tool({
    description: "Get top merchants/vendors by total spending or income for a period",
    inputSchema: z.object({
      year: z.string().describe("Year, e.g. '2025'"),
      month: z.string().optional().describe("Month 01-12, omit for full year"),
      type: z.enum(["income", "expense"]).optional().describe("Defaults to expense"),
      limit: z.number().optional().describe("Max results, default 10"),
    }),
    execute: async ({ year, month, type, limit }) => {
      const { filter } = buildMonthRange(year, month);
      const conditions = [filter];
      if (type) conditions.push(eq(transactions.type, type));
      else conditions.push(eq(transactions.type, "expense"));

      const results = await db
        .select({
          description: transactions.description,
          merchantName: merchants.name,
          total: sql<number>`SUM(${transactions.amount})`,
          count: sql<number>`COUNT(*)`,
        })
        .from(transactions)
        .leftJoin(merchants, eq(transactions.merchantId, merchants.id))
        .where(and(...conditions))
        .groupBy(transactions.description)
        .orderBy(sql`SUM(${transactions.amount}) DESC`)
        .limit(limit || 10);

      return {
        merchants: results.map((r) => ({
          name: r.merchantName || r.description,
          total: r.total,
          count: r.count,
        })),
      };
    },
  }),

  getBurnRate: tool({
    description: "Calculate monthly burn rate — average monthly income and expenses for a year",
    inputSchema: z.object({
      year: z.string().describe("Year, e.g. '2025'"),
    }),
    execute: async ({ year }) => {
      const { filter } = buildMonthRange(year);

      const byMonth = await db
        .select({
          month: sql<string>`SUBSTR(${transactions.date}, 1, 7)`,
          type: transactions.type,
          total: sql<number>`SUM(${transactions.amount})`,
        })
        .from(transactions)
        .where(filter)
        .groupBy(sql`SUBSTR(${transactions.date}, 1, 7)`, transactions.type)
        .orderBy(sql`SUBSTR(${transactions.date}, 1, 7)`);

      const monthsWithData = new Set(byMonth.map((m) => m.month)).size || 1;
      const totalExpenses = byMonth
        .filter((m) => m.type === "expense")
        .reduce((sum, m) => sum + m.total, 0);
      const totalIncome = byMonth
        .filter((m) => m.type === "income")
        .reduce((sum, m) => sum + m.total, 0);

      return {
        year,
        monthsWithData,
        totalIncome,
        totalExpenses,
        avgMonthlyIncome: Math.round(totalIncome / monthsWithData),
        avgMonthlyExpenses: Math.round(totalExpenses / monthsWithData),
        monthlyBurn: Math.round((totalExpenses - totalIncome) / monthsWithData),
        monthlyBreakdown: byMonth,
      };
    },
  }),

  comparePeriods: tool({
    description: "Compare financial data between two periods (e.g., this month vs last month)",
    inputSchema: z.object({
      period1Start: z.string().describe("Start date of first period YYYY-MM-DD"),
      period1End: z.string().describe("End date of first period YYYY-MM-DD"),
      period2Start: z.string().describe("Start date of second period YYYY-MM-DD"),
      period2End: z.string().describe("End date of second period YYYY-MM-DD"),
      period1Label: z.string().optional().describe("Label like 'This Month'"),
      period2Label: z.string().optional().describe("Label like 'Last Month'"),
    }),
    execute: async ({ period1Start, period1End, period2Start, period2End, period1Label, period2Label }) => {
      async function getPeriodSummary(start: string, end: string) {
        const totals = await db
          .select({
            type: transactions.type,
            total: sql<number>`SUM(${transactions.amount})`,
            count: sql<number>`COUNT(*)`,
          })
          .from(transactions)
          .where(buildDateFilter(start, end))
          .groupBy(transactions.type);

        const income = totals.find((t) => t.type === "income")?.total || 0;
        const expenses = totals.find((t) => t.type === "expense")?.total || 0;
        const count = totals.reduce((sum, t) => sum + (t.count || 0), 0);
        return { income, expenses, netProfit: income - expenses, transactionCount: count };
      }

      const p1 = await getPeriodSummary(period1Start, period1End);
      const p2 = await getPeriodSummary(period2Start, period2End);

      return {
        period1: { label: period1Label || `${period1Start} to ${period1End}`, ...p1 },
        period2: { label: period2Label || `${period2Start} to ${period2End}`, ...p2 },
        delta: {
          income: p1.income - p2.income,
          expenses: p1.expenses - p2.expenses,
          netProfit: p1.netProfit - p2.netProfit,
          incomeChangePercent: p2.income > 0 ? Math.round(((p1.income - p2.income) / p2.income) * 100) : null,
          expenseChangePercent: p2.expenses > 0 ? Math.round(((p1.expenses - p2.expenses) / p2.expenses) * 100) : null,
        },
      };
    },
  }),
};
