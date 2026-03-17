import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { transactions, categories } from "@/db/schema";
import { eq, and, gte, lte, ne } from "drizzle-orm";
import { sql } from "drizzle-orm";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const year =
      searchParams.get("year") || new Date().getFullYear().toString();

    const results = await db
      .select({
        date: transactions.date,
        description: transactions.description,
        amount: transactions.amount,
        type: transactions.type,
        categoryName: categories.name,
        source: transactions.source,
        merchantDomain: transactions.merchantDomain,
      })
      .from(transactions)
      .leftJoin(categories, eq(transactions.categoryId, categories.id))
      .where(
        and(
          gte(transactions.date, `${year}-01-01`),
          lte(transactions.date, `${year}-12-31`),
          ne(transactions.status, "failed")
        )
      )
      .orderBy(sql`${transactions.date} ASC`);

    // Build CSV
    const header = "Date,Description,Category,Amount,Type,Source\n";
    const rows = results
      .map((r) => {
        const desc = `"${(r.description || "").replace(/"/g, '""')}"`;
        const cat = r.categoryName || "Uncategorized";
        const amount =
          r.type === "income" ? r.amount.toFixed(2) : `-${r.amount.toFixed(2)}`;
        return `${r.date},${desc},${cat},${amount},${r.type},${r.source}`;
      })
      .join("\n");

    const csv = header + rows;

    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv",
        "Content-Disposition": `attachment; filename="transactions-${year}.csv"`,
      },
    });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Failed to export CSV";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
