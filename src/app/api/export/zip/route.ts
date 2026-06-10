import { NextRequest, NextResponse } from "next/server";
import JSZip from "jszip";
import { getYearSummary, getYearTransactions } from "@/lib/export-data";
import {
  buildBalanceSheetWorkbook,
  buildProfitAndLossWorkbook,
  buildTransactionsWorkbook,
} from "@/lib/export-workbooks";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const year =
      searchParams.get("year") || new Date().getFullYear().toString();

    const [summary, txns] = await Promise.all([
      getYearSummary(year),
      getYearTransactions(year),
    ]);

    const balanceWb = buildBalanceSheetWorkbook(summary);
    const plWb = buildProfitAndLossWorkbook(summary);
    const txnWb = buildTransactionsWorkbook(year, txns);

    const [balanceBuf, plBuf, txnBuf] = await Promise.all([
      balanceWb.xlsx.writeBuffer(),
      plWb.xlsx.writeBuffer(),
      txnWb.xlsx.writeBuffer(),
    ]);

    // Folder name + numeric prefixes so accountants see the year and ordering.
    const folder = `Accounting-${year}`;
    const zip = new JSZip();
    const dir = zip.folder(folder)!;
    dir.file(`${year}-01-Balance-Sheet.xlsx`, balanceBuf);
    dir.file(`${year}-02-Profit-and-Loss.xlsx`, plBuf);
    dir.file(`${year}-03-Transactions.xlsx`, txnBuf);

    const zipBuf = await zip.generateAsync({ type: "nodebuffer" });

    return new NextResponse(new Uint8Array(zipBuf), {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${folder}.zip"`,
      },
    });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Failed to export ZIP";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
