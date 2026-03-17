import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { transactions, categories, merchants } from "@/db/schema";
import { eq, and, gte, lte, sql, ne } from "drizzle-orm";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const year =
      searchParams.get("year") || new Date().getFullYear().toString();
    const month = searchParams.get("month"); // optional: "01"-"12"

    let startDate: string;
    let endDate: string;
    let prevStartDate: string;
    let prevEndDate: string;

    if (month) {
      // Monthly view
      const m = month.padStart(2, "0");
      startDate = `${year}-${m}-01`;
      // End of month: use next month's first day logic
      const nextMonth = parseInt(m) === 12 ? 1 : parseInt(m) + 1;
      const nextYear = parseInt(m) === 12 ? parseInt(year) + 1 : parseInt(year);
      endDate = `${nextYear}-${String(nextMonth).padStart(2, "0")}-01`;

      // Previous month for delta comparison
      const prevMonth = parseInt(m) === 1 ? 12 : parseInt(m) - 1;
      const prevYear = parseInt(m) === 1 ? parseInt(year) - 1 : parseInt(year);
      prevStartDate = `${prevYear}-${String(prevMonth).padStart(2, "0")}-01`;
      prevEndDate = startDate;
    } else {
      // Yearly view
      startDate = `${year}-01-01`;
      endDate = `${year}-12-31`;
      const prevYear = parseInt(year) - 1;
      prevStartDate = `${prevYear}-01-01`;
      prevEndDate = `${prevYear}-12-31`;
    }

    // Exclude failed transactions from all financial calculations
    const completedOnly = ne(transactions.status, "failed");

    // Use < for monthly (exclusive end), <= for yearly (inclusive end)
    const dateFilter = month
      ? and(gte(transactions.date, startDate), sql`${transactions.date} < ${endDate}`, completedOnly)
      : and(gte(transactions.date, startDate), lte(transactions.date, endDate), completedOnly);

    const prevDateFilter = month
      ? and(gte(transactions.date, prevStartDate), sql`${transactions.date} < ${prevEndDate}`, completedOnly)
      : and(gte(transactions.date, prevStartDate), lte(transactions.date, prevEndDate), completedOnly);

    // Total income and expenses
    const totals = await db
      .select({
        type: transactions.type,
        total: sql<number>`SUM(${transactions.amount})`,
        count: sql<number>`COUNT(*)`,
      })
      .from(transactions)
      .where(dateFilter)
      .groupBy(transactions.type);

    const income = totals.find((t) => t.type === "income");
    const expense = totals.find((t) => t.type === "expense");

    // Breakdown by category
    const byCategory = await db
      .select({
        categoryId: transactions.categoryId,
        categoryName: categories.name,
        categoryColor: categories.color,
        type: transactions.type,
        total: sql<number>`SUM(${transactions.amount})`,
        count: sql<number>`COUNT(*)`,
      })
      .from(transactions)
      .leftJoin(categories, eq(transactions.categoryId, categories.id))
      .where(dateFilter)
      .groupBy(transactions.categoryId, transactions.type);

    // Monthly breakdown
    const byMonth = await db
      .select({
        month: sql<string>`SUBSTR(${transactions.date}, 1, 7)`,
        type: transactions.type,
        total: sql<number>`SUM(${transactions.amount})`,
      })
      .from(transactions)
      .where(dateFilter)
      .groupBy(sql`SUBSTR(${transactions.date}, 1, 7)`, transactions.type)
      .orderBy(sql`SUBSTR(${transactions.date}, 1, 7)`);

    // Breakdown by merchant/description (for income sources & top expenses)
    const byMerchant = await db
      .select({
        description: transactions.description,
        merchantDomain: transactions.merchantDomain,
        merchantName: merchants.name,
        type: transactions.type,
        total: sql<number>`SUM(${transactions.amount})`,
        count: sql<number>`COUNT(*)`,
      })
      .from(transactions)
      .leftJoin(merchants, eq(transactions.merchantId, merchants.id))
      .where(dateFilter)
      .groupBy(transactions.description, transactions.type)
      .orderBy(sql`SUM(${transactions.amount}) DESC`);

    // Daily breakdown (only for monthly view)
    const byDay = month
      ? await db
          .select({
            day: sql<string>`${transactions.date}`,
            type: transactions.type,
            total: sql<number>`SUM(${transactions.amount})`,
          })
          .from(transactions)
          .where(dateFilter)
          .groupBy(transactions.date, transactions.type)
          .orderBy(transactions.date)
      : [];

    // Previous period category totals (for expense delta)
    const prevByCategory = await db
      .select({
        categoryId: transactions.categoryId,
        categoryName: categories.name,
        type: transactions.type,
        total: sql<number>`SUM(${transactions.amount})`,
      })
      .from(transactions)
      .leftJoin(categories, eq(transactions.categoryId, categories.id))
      .where(prevDateFilter)
      .groupBy(transactions.categoryId, transactions.type);

    // Previous period totals (for burn rate trend)
    const prevTotals = await db
      .select({
        type: transactions.type,
        total: sql<number>`SUM(${transactions.amount})`,
      })
      .from(transactions)
      .where(prevDateFilter)
      .groupBy(transactions.type);

    // Calculate burn rate: average monthly burn across all months in the year
    const monthsWithData = new Set(byMonth.map((m) => m.month)).size || 1;
    const totalExpenses = expense?.total || 0;
    const totalIncome = income?.total || 0;
    const avgMonthlyExpenses = totalExpenses / monthsWithData;
    const avgMonthlyIncome = totalIncome / monthsWithData;
    const monthlyBurn = avgMonthlyExpenses - avgMonthlyIncome;

    return NextResponse.json({
      year,
      month: month || null,
      totalIncome: totalIncome,
      totalExpenses: totalExpenses,
      netProfit: totalIncome - totalExpenses,
      transactionCount: (income?.count || 0) + (expense?.count || 0),
      byCategory,
      byMonth,
      byDay,
      byMerchant,
      burnRate: {
        avgMonthlyExpenses,
        avgMonthlyIncome,
        monthlyBurn,
        monthsWithData,
      },
      expenseDelta: {
        current: byCategory.filter((c) => c.type === "expense"),
        previous: prevByCategory.filter((c) => c.type === "expense"),
        prevTotalExpenses: prevTotals.find((t) => t.type === "expense")?.total || 0,
        prevTotalIncome: prevTotals.find((t) => t.type === "income")?.total || 0,
      },
    });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Failed to fetch summary";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
