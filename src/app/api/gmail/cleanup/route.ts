import { NextResponse } from "next/server";
import { db } from "@/db";
import { transactions, invoices, attachments, processedEmails } from "@/db/schema";
import { eq, and, isNotNull } from "drizzle-orm";

/**
 * POST /api/gmail/cleanup
 *
 * Removes all transactions with source="gmail" (which were double-counting
 * bank transactions). Preserves their invoices by unlinking them so they
 * can be matched to the real bank transactions via the invoice-matching system.
 */
export async function POST() {
  try {
    // 1. Find all gmail-sourced transactions
    const gmailTxns = await db
      .select({ id: transactions.id })
      .from(transactions)
      .where(eq(transactions.source, "gmail"));

    if (gmailTxns.length === 0) {
      return NextResponse.json({
        message: "No gmail-sourced transactions found. Nothing to clean up.",
        deleted: 0,
        invoicesUnlinked: 0,
      });
    }

    const txnIds = gmailTxns.map((t) => t.id);

    // 2. Unlink invoices — set transactionId=null and status="unpaid"
    //    so the invoice-matching system can link them to real bank transactions
    let invoicesUnlinked = 0;
    for (const txnId of txnIds) {
      const result = await db
        .update(invoices)
        .set({ transactionId: null, status: "pending" })
        .where(eq(invoices.transactionId, txnId));
      invoicesUnlinked += result.changes;
    }

    // 3. Unlink attachments — clear transactionId (keep invoiceId link)
    for (const txnId of txnIds) {
      await db
        .update(attachments)
        .set({ transactionId: null })
        .where(eq(attachments.transactionId, txnId));
    }

    // 4. Unlink processedEmails — clear transactionId
    for (const txnId of txnIds) {
      await db
        .update(processedEmails)
        .set({ transactionId: null, hasTransaction: false })
        .where(eq(processedEmails.transactionId, txnId));
    }

    // 5. Delete the gmail-sourced transactions
    await db.delete(transactions).where(eq(transactions.source, "gmail"));

    return NextResponse.json({
      message: `Cleaned up ${txnIds.length} gmail-sourced transactions. ${invoicesUnlinked} invoices unlinked and ready for matching.`,
      deleted: txnIds.length,
      invoicesUnlinked,
    });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Cleanup failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
