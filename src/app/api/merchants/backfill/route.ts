import { NextResponse } from "next/server";
import { db } from "@/db";
import { transactions } from "@/db/schema";
import { isNull, eq } from "drizzle-orm";
import { findOrCreateMerchant } from "@/lib/merchants";

// POST: Backfill merchantId for transactions that have a description but no merchantId
export async function POST() {
  try {
    const unlinked = await db
      .select({
        id: transactions.id,
        description: transactions.description,
      })
      .from(transactions)
      .where(isNull(transactions.merchantId));

    let updated = 0;
    for (const txn of unlinked) {
      const rawName = txn.description;
      if (!rawName || rawName === "Transaction") continue;

      const merchant = await findOrCreateMerchant(rawName);

      await db
        .update(transactions)
        .set({
          merchantId: merchant.id,
          merchantDomain: merchant.domain,
        })
        .where(eq(transactions.id, txn.id));

      updated++;
    }

    return NextResponse.json({ updated, total: unlinked.length });
  } catch (error: unknown) {
    console.error("Backfill error:", error);
    const message =
      error instanceof Error ? error.message : "Failed to backfill";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
