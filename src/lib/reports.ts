import { db } from "@/db";
import {
  transactions,
  categories,
  chartOfAccounts,
  journalEntries,
  journalLines,
} from "@/db/schema";
import { eq, and, gte, lte, ne, sql } from "drizzle-orm";

// ---------------------------------------------------------------------------
// Operating P&L (from the single-entry `transactions` table — bank sync, etc.)
// ---------------------------------------------------------------------------

export interface OperatingCategoryLine {
  categoryName: string | null;
  total: number;
  count: number;
}

export interface OperatingPnl {
  totalIncome: number;
  totalExpenses: number;
  netProfit: number;
  transactionCount: number;
  incomeCategories: OperatingCategoryLine[];
  expenseCategories: OperatingCategoryLine[];
}

/**
 * Operating income & expenses for a year, grouped by category.
 * Excludes failed transactions (matches the rest of the app).
 */
export async function getOperatingPnl(year: string): Promise<OperatingPnl> {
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

  const incomeCategories = byCategory
    .filter((c) => c.type === "income")
    .sort((a, b) => b.total - a.total);
  const expenseCategories = byCategory
    .filter((c) => c.type === "expense")
    .sort((a, b) => b.total - a.total);

  const totalIncome = incomeCategories.reduce((s, c) => s + c.total, 0);
  const totalExpenses = expenseCategories.reduce((s, c) => s + c.total, 0);
  const transactionCount = byCategory.reduce((s, c) => s + c.count, 0);

  return {
    totalIncome,
    totalExpenses,
    netProfit: totalIncome - totalExpenses,
    transactionCount,
    incomeCategories,
    expenseCategories,
  };
}

// ---------------------------------------------------------------------------
// Ledger (double-entry chart of accounts + journal entries)
// ---------------------------------------------------------------------------

export interface AccountBalance {
  id: number;
  code: string;
  name: string;
  type: "asset" | "liability" | "equity" | "revenue" | "expense";
  subtype: string | null;
  isContra: boolean;
  normalBalance: "debit" | "credit";
  debit: number;
  credit: number;
  /** Signed in the account's natural direction (debit-normal: dr−cr, credit-normal: cr−dr). */
  balance: number;
}

/**
 * Net debit/credit per account from all journal lines dated on or before `asOf`.
 * `balance` is expressed in the account's normal-balance direction.
 */
export async function getAccountBalances(asOf: string): Promise<AccountBalance[]> {
  const rows = await db
    .select({
      id: chartOfAccounts.id,
      code: chartOfAccounts.code,
      name: chartOfAccounts.name,
      type: chartOfAccounts.type,
      subtype: chartOfAccounts.subtype,
      isContra: chartOfAccounts.isContra,
      normalBalance: chartOfAccounts.normalBalance,
      debit: sql<number>`COALESCE(SUM(${journalLines.debit}), 0)`,
      credit: sql<number>`COALESCE(SUM(${journalLines.credit}), 0)`,
    })
    .from(chartOfAccounts)
    .leftJoin(journalLines, eq(journalLines.accountId, chartOfAccounts.id))
    .leftJoin(
      journalEntries,
      and(
        eq(journalLines.entryId, journalEntries.id),
        lte(journalEntries.date, asOf)
      )
    )
    .groupBy(chartOfAccounts.id)
    .orderBy(chartOfAccounts.code);

  return rows.map((r) => ({
    ...r,
    balance:
      r.normalBalance === "debit"
        ? r.debit - r.credit
        : r.credit - r.debit,
  }));
}

/** Ledger revenue − expense for a single year (journal-entry P&L, e.g. depreciation). */
export interface LedgerPnl {
  revenue: AccountBalance[];
  expenses: AccountBalance[];
  totalRevenue: number;
  totalExpenses: number;
  netIncome: number;
}

export async function getLedgerPnl(year: string): Promise<LedgerPnl> {
  // Sum only lines whose entry falls within the year.
  const rows = await db
    .select({
      id: chartOfAccounts.id,
      code: chartOfAccounts.code,
      name: chartOfAccounts.name,
      type: chartOfAccounts.type,
      subtype: chartOfAccounts.subtype,
      isContra: chartOfAccounts.isContra,
      normalBalance: chartOfAccounts.normalBalance,
      debit: sql<number>`COALESCE(SUM(${journalLines.debit}), 0)`,
      credit: sql<number>`COALESCE(SUM(${journalLines.credit}), 0)`,
    })
    .from(chartOfAccounts)
    .leftJoin(journalLines, eq(journalLines.accountId, chartOfAccounts.id))
    .innerJoin(
      journalEntries,
      and(
        eq(journalLines.entryId, journalEntries.id),
        gte(journalEntries.date, `${year}-01-01`),
        lte(journalEntries.date, `${year}-12-31`)
      )
    )
    .groupBy(chartOfAccounts.id)
    .orderBy(chartOfAccounts.code);

  const lines: AccountBalance[] = rows.map((r) => ({
    ...r,
    balance:
      r.normalBalance === "debit" ? r.debit - r.credit : r.credit - r.debit,
  }));

  const revenue = lines.filter((l) => l.type === "revenue" && l.balance !== 0);
  const expenses = lines.filter((l) => l.type === "expense" && l.balance !== 0);
  const totalRevenue = revenue.reduce((s, l) => s + l.balance, 0);
  const totalExpenses = expenses.reduce((s, l) => s + l.balance, 0);

  return {
    revenue,
    expenses,
    totalRevenue,
    totalExpenses,
    netIncome: totalRevenue - totalExpenses,
  };
}

// ---------------------------------------------------------------------------
// Balance Sheet (derived purely from the ledger so it always balances)
// ---------------------------------------------------------------------------

export interface BalanceSheetSection {
  accounts: Array<{ code: string; name: string; amount: number; isContra: boolean }>;
  total: number;
}

export interface BalanceSheet {
  asOf: string;
  year: string;
  assets: BalanceSheetSection;
  liabilities: BalanceSheetSection;
  equity: BalanceSheetSection & { currentYearEarnings: number };
  totalLiabilitiesAndEquity: number;
  balanced: boolean;
  difference: number;
}

/**
 * Balance sheet as of a date, built from posted journal entries.
 *
 * Assets are summed as (debits − credits) so contra-assets (Accumulated
 * Depreciation) naturally reduce the total. Liabilities/equity are summed in
 * their credit-normal direction. Current-year ledger net income is rolled into
 * equity as "Current Year Earnings", which keeps Assets = Liabilities + Equity
 * whenever every entry is itself balanced.
 */
export async function getBalanceSheet(
  year: string,
  asOf?: string
): Promise<BalanceSheet> {
  const effectiveAsOf = asOf || `${year}-12-31`;
  const balances = await getAccountBalances(effectiveAsOf);

  const toLine = (b: AccountBalance) => ({
    code: b.code,
    name: b.name,
    amount: b.balance,
    isContra: b.isContra,
  });

  const assetAccts = balances.filter((b) => b.type === "asset" && b.balance !== 0);
  const liabilityAccts = balances.filter(
    (b) => b.type === "liability" && b.balance !== 0
  );
  const equityAccts = balances.filter((b) => b.type === "equity" && b.balance !== 0);

  const assetsTotal = assetAccts.reduce((s, b) => s + b.balance, 0);
  const liabilitiesTotal = liabilityAccts.reduce((s, b) => s + b.balance, 0);
  const equityAccountsTotal = equityAccts.reduce((s, b) => s + b.balance, 0);

  // Current-year earnings from ledger P&L (e.g. depreciation) flow into equity.
  const ledger = await getLedgerPnl(year);
  const currentYearEarnings = ledger.netIncome;
  const equityTotal = equityAccountsTotal + currentYearEarnings;

  const totalLiabilitiesAndEquity = liabilitiesTotal + equityTotal;
  const difference = round2(assetsTotal - totalLiabilitiesAndEquity);

  return {
    asOf: effectiveAsOf,
    year,
    assets: { accounts: assetAccts.map(toLine), total: assetsTotal },
    liabilities: {
      accounts: liabilityAccts.map(toLine),
      total: liabilitiesTotal,
    },
    equity: {
      accounts: equityAccts.map(toLine),
      currentYearEarnings,
      total: equityTotal,
    },
    totalLiabilitiesAndEquity,
    balanced: Math.abs(difference) < 0.01,
    difference,
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
