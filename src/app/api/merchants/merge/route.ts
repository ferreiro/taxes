import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { merchants, transactions, invoices, merchantRules } from "@/db/schema";
import { eq } from "drizzle-orm";

export async function POST(req: NextRequest) {
  try {
    const { keepId, removeId } = await req.json();

    if (!keepId || !removeId || keepId === removeId) {
      return NextResponse.json(
        { error: "keepId and removeId are required and must differ" },
        { status: 400 }
      );
    }

    const [keep] = await db.select().from(merchants).where(eq(merchants.id, keepId));
    const [remove] = await db.select().from(merchants).where(eq(merchants.id, removeId));

    if (!keep || !remove) {
      return NextResponse.json({ error: "One or both merchants not found" }, { status: 404 });
    }

    // All updates in a single transaction for atomicity
    db.transaction((tx) => {
      // 1. Reassign transactions
      tx.update(transactions)
        .set({ merchantId: keep.id, merchantDomain: keep.domain })
        .where(eq(transactions.merchantId, remove.id))
        .run();

      // 2. Reassign invoices
      tx.update(invoices)
        .set({ merchantId: keep.id })
        .where(eq(invoices.merchantId, remove.id))
        .run();

      // 3. Transfer or delete merchant rules
      const keepRule = tx
        .select()
        .from(merchantRules)
        .where(eq(merchantRules.merchantDomain, keep.domain))
        .get();

      const removeRule = tx
        .select()
        .from(merchantRules)
        .where(eq(merchantRules.merchantDomain, remove.domain))
        .get();

      if (removeRule && !keepRule) {
        // Transfer rule to the kept merchant
        tx.update(merchantRules)
          .set({ merchantDomain: keep.domain, merchantName: keep.name })
          .where(eq(merchantRules.id, removeRule.id))
          .run();
      } else if (removeRule) {
        // Keep already has a rule; delete the duplicate
        tx.delete(merchantRules).where(eq(merchantRules.id, removeRule.id)).run();
      }

      // 4. Delete the removed merchant
      tx.delete(merchants).where(eq(merchants.id, remove.id)).run();
    });

    return NextResponse.json({
      success: true,
      kept: { id: keep.id, domain: keep.domain, name: keep.name },
      removed: { id: remove.id, domain: remove.domain, name: remove.name },
    });
  } catch (error: unknown) {
    console.error("Merge error:", error);
    const message = error instanceof Error ? error.message : "Failed to merge merchants";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
