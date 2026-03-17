import { NextRequest, NextResponse } from "next/server";
import { getTransactions } from "@/lib/mercury";
import { db } from "@/db";
import { transactions } from "@/db/schema";
import { findOrCreateMerchant } from "@/lib/merchants";

export async function POST(req: NextRequest) {
  try {
    const { accountId, year } = await req.json();

    if (!accountId || !year) {
      return NextResponse.json(
        { error: "accountId and year are required" },
        { status: 400 }
      );
    }

    const startDate = `${year}-01-01`;
    const endDate = `${year}-12-31`;

    const mercuryTxns = await getTransactions(accountId, startDate, endDate);

    let inserted = 0;
    let failed = 0;
    for (const txn of mercuryTxns) {
      const isIncome = txn.amount > 0;
      const amount = Math.abs(txn.amount);
      const description =
        txn.counterpartyName || txn.externalMemo || txn.kind || "Transaction";
      const notes = [txn.note, txn.externalMemo].filter(Boolean).join(" | ") || null;
      const isFailed =
        txn.status === "failed" || txn.status === "cancelled";

      // Find or create merchant from counterparty name
      let merchantId: number | null = null;
      let merchantDomain: string | null = null;
      if (txn.counterpartyName) {
        const merchant = await findOrCreateMerchant(txn.counterpartyName);
        merchantId = merchant.id;
        merchantDomain = merchant.domain;
      }

      await db
        .insert(transactions)
        .values({
          date: (txn.postedAt || txn.createdAt).split("T")[0],
          description,
          amount,
          type: isIncome ? "income" : "expense",
          status: isFailed ? "failed" : "completed",
          source: "bank",
          merchantId,
          merchantDomain,
          notes,
          kind: txn.kind || null,
          externalId: txn.id,
          rawData: JSON.stringify(txn),
        })
        .onConflictDoNothing({ target: transactions.externalId });

      if (isFailed) failed++;
      else inserted++;
    }

    return NextResponse.json({
      total: mercuryTxns.length,
      inserted,
      failed,
      year,
    });
  } catch (error: unknown) {
    console.error("Error syncing Mercury transactions:", error);
    const message =
      error instanceof Error ? error.message : "Failed to sync transactions";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
