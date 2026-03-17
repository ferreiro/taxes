import { NextResponse } from "next/server";
import { db } from "@/db";
import { processedEmails, transactions, invoices } from "@/db/schema";
import { eq, isNotNull } from "drizzle-orm";

// POST: Backfill invoices from existing processedEmails that created transactions
export async function POST() {
  try {
    // Find all processed emails that created a transaction but don't have an invoice yet
    const emailsWithTxns = await db
      .select({
        messageId: processedEmails.messageId,
        from: processedEmails.from,
        subject: processedEmails.subject,
        emailDate: processedEmails.emailDate,
        extractedAmount: processedEmails.extractedAmount,
        extractedMerchant: processedEmails.extractedMerchant,
        transactionId: processedEmails.transactionId,
      })
      .from(processedEmails)
      .where(isNotNull(processedEmails.transactionId));

    let created = 0;

    for (const email of emailsWithTxns) {
      if (!email.transactionId) continue;

      // Check if invoice already exists for this email
      const [existing] = await db
        .select({ id: invoices.id })
        .from(invoices)
        .where(eq(invoices.emailMessageId, email.messageId))
        .limit(1);

      if (existing) continue;

      // Get transaction details for merchantId
      const [txn] = await db
        .select({
          merchantId: transactions.merchantId,
          date: transactions.date,
          amount: transactions.amount,
          description: transactions.description,
        })
        .from(transactions)
        .where(eq(transactions.id, email.transactionId))
        .limit(1);

      if (!txn) continue;

      await db.insert(invoices).values({
        source: "email_sync",
        vendor:
          email.extractedMerchant || email.subject || "Unknown Vendor",
        amount: email.extractedAmount || txn.amount,
        issueDate: txn.date,
        status: "paid",
        merchantId: txn.merchantId,
        transactionId: email.transactionId,
        emailMessageId: email.messageId,
        emailFrom: email.from,
        emailSubject: email.subject,
        emailBody: null, // Original body not stored in processedEmails
      });

      created++;
    }

    return NextResponse.json({
      created,
      totalEmailsWithTransactions: emailsWithTxns.length,
    });
  } catch (error: unknown) {
    console.error("Backfill invoices error:", error);
    const message =
      error instanceof Error ? error.message : "Failed to backfill";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
