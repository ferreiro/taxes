import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import {
  invoices,
  invoiceMatches,
  transactions,
  merchants,
  attachments,
} from "@/db/schema";
import { eq, and, isNull, not, inArray, sql } from "drizzle-orm";

// GET: Return unmatched invoices (no transactionId, no pending match suggestions)
export async function GET() {
  try {
    // Get invoice IDs that have pending match suggestions (exclude those)
    const pendingMatchIds = await db
      .select({ invoiceId: invoiceMatches.invoiceId })
      .from(invoiceMatches)
      .where(eq(invoiceMatches.status, "pending"));
    const excludeIds = pendingMatchIds.map((r) => r.invoiceId);

    const conditions = [
      isNull(invoices.transactionId),
      eq(invoices.status, "pending"),
    ];
    if (excludeIds.length > 0) {
      conditions.push(not(inArray(invoices.id, excludeIds)));
    }

    const unmatched = await db
      .select({
        id: invoices.id,
        vendor: invoices.vendor,
        amount: invoices.amount,
        issueDate: invoices.issueDate,
        invoiceNumber: invoices.invoiceNumber,
        source: invoices.source,
        merchantId: invoices.merchantId,
        merchantName: merchants.name,
        merchantDomain: merchants.domain,
        merchantWebsite: merchants.website,
        emailFrom: invoices.emailFrom,
        emailSubject: invoices.emailSubject,
        attachmentCount: sql<number>`(select count(*) from attachments where attachments.invoice_id = ${invoices.id})`,
      })
      .from(invoices)
      .leftJoin(merchants, eq(invoices.merchantId, merchants.id))
      .where(and(...conditions))
      .orderBy(sql`${invoices.amount} DESC`);

    return NextResponse.json({ invoices: unmatched });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Failed to fetch unmatched";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// POST: Take action on an unmatched invoice
export async function POST(req: NextRequest) {
  try {
    const { invoiceId, action } = (await req.json()) as {
      invoiceId: number;
      action: "create_transaction" | "dismiss";
    };

    if (!invoiceId || !["create_transaction", "dismiss"].includes(action)) {
      return NextResponse.json(
        { error: "invoiceId and action (create_transaction|dismiss) required" },
        { status: 400 }
      );
    }

    // Get the invoice
    const [inv] = await db
      .select()
      .from(invoices)
      .where(eq(invoices.id, invoiceId));

    if (!inv) {
      return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
    }

    if (action === "dismiss") {
      // Delete the invoice and its attachments
      await db
        .delete(attachments)
        .where(eq(attachments.invoiceId, invoiceId));
      await db.delete(invoices).where(eq(invoices.id, invoiceId));

      return NextResponse.json({ success: true, action: "dismissed" });
    }

    if (action === "create_transaction") {
      // Get merchant domain if available
      let merchantDomain: string | null = null;
      if (inv.merchantId) {
        const [m] = await db
          .select({ domain: merchants.domain })
          .from(merchants)
          .where(eq(merchants.id, inv.merchantId));
        merchantDomain = m?.domain || null;
      }

      // Create a manual transaction from the invoice
      const [txn] = await db
        .insert(transactions)
        .values({
          date: inv.issueDate,
          description: inv.vendor,
          amount: inv.amount,
          type: "expense",
          source: "manual",
          merchantId: inv.merchantId,
          merchantDomain,
          status: "completed",
          notes: "Created from unmatched email invoice (paid from personal account)",
        })
        .returning();

      // Link invoice to the new transaction
      await db
        .update(invoices)
        .set({ transactionId: txn.id, status: "paid" })
        .where(eq(invoices.id, invoiceId));

      // Link any attachments to the transaction too
      await db
        .update(attachments)
        .set({ transactionId: txn.id })
        .where(eq(attachments.invoiceId, invoiceId));

      return NextResponse.json({
        success: true,
        action: "created",
        transactionId: txn.id,
      });
    }
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Failed to process";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
