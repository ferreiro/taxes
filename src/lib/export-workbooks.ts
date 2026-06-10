import ExcelJS from "exceljs";
import type { YearSummary, ExportTransaction } from "./export-data";

const CURRENCY_FMT = '"$"#,##0.00';
const HEADER_FILL: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FF1F2937" },
};

function styleHeaderRow(row: ExcelJS.Row) {
  row.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = HEADER_FILL;
    cell.alignment = { vertical: "middle" };
  });
}

function titleRow(ws: ExcelJS.Worksheet, span: number, text: string, sub?: string) {
  ws.mergeCells(1, 1, 1, span);
  const title = ws.getCell(1, 1);
  title.value = text;
  title.font = { bold: true, size: 16 };
  if (sub) {
    ws.mergeCells(2, 1, 2, span);
    const subCell = ws.getCell(2, 1);
    subCell.value = sub;
    subCell.font = { italic: true, color: { argb: "FF6B7280" } };
  }
}

/**
 * Balance Sheet workbook: income & expense summary grouped by category,
 * mirroring the on-screen Income & Expense Statement.
 */
export function buildBalanceSheetWorkbook(summary: YearSummary): ExcelJS.Workbook {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Accountant";
  const ws = wb.addWorksheet(`Balance Sheet ${summary.year}`);
  ws.columns = [{ width: 42 }, { width: 18 }, { width: 12 }];

  titleRow(ws, 3, `Income & Expense Statement — ${summary.year}`, `For the Year Ended December 31, ${summary.year}`);
  ws.addRow([]);

  const header = ws.addRow(["Category", "Amount", "Transactions"]);
  styleHeaderRow(header);

  ws.addRow(["INCOME", null, null]).font = { bold: true };
  for (const c of summary.incomeCategories) {
    const row = ws.addRow([c.categoryName || "Uncategorized", c.total, c.count]);
    row.getCell(2).numFmt = CURRENCY_FMT;
  }
  const totalIncome = ws.addRow(["Total Income", summary.totalIncome, null]);
  totalIncome.font = { bold: true };
  totalIncome.getCell(2).numFmt = CURRENCY_FMT;

  ws.addRow([]);
  ws.addRow(["EXPENSES", null, null]).font = { bold: true };
  for (const c of summary.expenseCategories) {
    const row = ws.addRow([c.categoryName || "Uncategorized", c.total, c.count]);
    row.getCell(2).numFmt = CURRENCY_FMT;
  }
  const totalExpenses = ws.addRow(["Total Expenses", summary.totalExpenses, null]);
  totalExpenses.font = { bold: true };
  totalExpenses.getCell(2).numFmt = CURRENCY_FMT;

  ws.addRow([]);
  const net = ws.addRow([
    summary.netProfit >= 0 ? "Net Profit" : "Net Loss",
    summary.netProfit,
    null,
  ]);
  net.font = { bold: true, size: 13 };
  net.getCell(2).numFmt = CURRENCY_FMT;

  return wb;
}

/**
 * Profit & Loss workbook: revenue/expense totals plus a month-by-month breakdown.
 */
export function buildProfitAndLossWorkbook(summary: YearSummary): ExcelJS.Workbook {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Accountant";
  const ws = wb.addWorksheet(`P&L ${summary.year}`);
  ws.columns = [{ width: 20 }, { width: 18 }, { width: 18 }, { width: 18 }];

  titleRow(ws, 4, `Profit & Loss Statement — ${summary.year}`, `For the Year Ended December 31, ${summary.year}`);
  ws.addRow([]);

  // Summary block
  const summaryHeader = ws.addRow(["Summary", "Amount", null, null]);
  styleHeaderRow(summaryHeader);
  const rev = ws.addRow(["Total Revenue", summary.totalIncome, null, null]);
  rev.getCell(2).numFmt = CURRENCY_FMT;
  const exp = ws.addRow(["Total Expenses", summary.totalExpenses, null, null]);
  exp.getCell(2).numFmt = CURRENCY_FMT;
  const net = ws.addRow([
    summary.netProfit >= 0 ? "Net Profit" : "Net Loss",
    summary.netProfit,
    null,
    null,
  ]);
  net.font = { bold: true };
  net.getCell(2).numFmt = CURRENCY_FMT;

  ws.addRow([]);

  // Monthly breakdown
  const monthHeader = ws.addRow(["Month", "Income", "Expenses", "Net"]);
  styleHeaderRow(monthHeader);
  for (const m of summary.byMonth) {
    const row = ws.addRow([m.month, m.income, m.expenses, m.net]);
    [2, 3, 4].forEach((i) => (row.getCell(i).numFmt = CURRENCY_FMT));
  }
  const totalRow = ws.addRow([
    "Total",
    summary.totalIncome,
    summary.totalExpenses,
    summary.netProfit,
  ]);
  totalRow.font = { bold: true };
  [2, 3, 4].forEach((i) => (totalRow.getCell(i).numFmt = CURRENCY_FMT));

  return wb;
}

/**
 * Transactions workbook: every transaction for the year with full detail.
 */
export function buildTransactionsWorkbook(
  year: string,
  txns: ExportTransaction[]
): ExcelJS.Workbook {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Accountant";
  const ws = wb.addWorksheet(`Transactions ${year}`);
  ws.columns = [
    { header: "Date", key: "date", width: 12 },
    { header: "Description", key: "description", width: 40 },
    { header: "Category", key: "category", width: 22 },
    { header: "Type", key: "type", width: 10 },
    { header: "Amount", key: "amount", width: 14 },
    { header: "Refund", key: "refund", width: 9 },
    { header: "Merchant", key: "merchant", width: 24 },
    { header: "Source", key: "source", width: 10 },
    { header: "Status", key: "status", width: 12 },
    { header: "Notes", key: "notes", width: 30 },
  ];
  styleHeaderRow(ws.getRow(1));

  for (const t of txns) {
    const row = ws.addRow({
      date: t.date,
      description: t.description,
      category: t.categoryName || "Uncategorized",
      type: t.type,
      amount: t.signedAmount,
      refund: t.isRefund ? "Yes" : "No",
      merchant: t.merchantName || t.merchantDomain || "",
      source: t.source,
      status: t.status,
      notes: t.notes || "",
    });
    row.getCell("amount").numFmt = CURRENCY_FMT;
  }

  // Freeze the header row and enable an auto-filter over the data.
  ws.views = [{ state: "frozen", ySplit: 1 }];
  ws.autoFilter = { from: "A1", to: `J${txns.length + 1}` };

  return wb;
}
