import { NextRequest, NextResponse } from "next/server";
import { getYearSummary } from "@/lib/export-data";

function csvCell(value: string | number): string {
  const s = String(value);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const year =
      searchParams.get("year") || new Date().getFullYear().toString();

    const summary = await getYearSummary(year);

    const lines: string[] = [];
    lines.push(`Income & Expense Statement,${year}`);
    lines.push("");
    lines.push("Section,Category,Amount,Transactions");

    for (const c of summary.incomeCategories) {
      lines.push(
        `Income,${csvCell(c.categoryName || "Uncategorized")},${c.total.toFixed(2)},${c.count}`
      );
    }
    lines.push(`Income,Total Income,${summary.totalIncome.toFixed(2)},`);
    lines.push("");

    for (const c of summary.expenseCategories) {
      lines.push(
        `Expense,${csvCell(c.categoryName || "Uncategorized")},${c.total.toFixed(2)},${c.count}`
      );
    }
    lines.push(`Expense,Total Expenses,${summary.totalExpenses.toFixed(2)},`);
    lines.push("");
    lines.push(
      `Summary,${summary.netProfit >= 0 ? "Net Profit" : "Net Loss"},${summary.netProfit.toFixed(2)},`
    );

    const csv = lines.join("\n");

    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv",
        "Content-Disposition": `attachment; filename="balance-sheet-${year}.csv"`,
      },
    });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Failed to export balance CSV";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
