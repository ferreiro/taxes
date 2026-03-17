import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { invoices, merchants, attachments } from "@/db/schema";
import { eq } from "drizzle-orm";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const invId = parseInt(id);

    const [inv] = await db
      .select({
        id: invoices.id,
        source: invoices.source,
        vendor: invoices.vendor,
        invoiceNumber: invoices.invoiceNumber,
        amount: invoices.amount,
        issueDate: invoices.issueDate,
        dueDate: invoices.dueDate,
        status: invoices.status,
        merchantId: invoices.merchantId,
        merchantName: merchants.name,
        merchantWebsite: merchants.website,
        transactionId: invoices.transactionId,
        emailMessageId: invoices.emailMessageId,
        emailFrom: invoices.emailFrom,
        emailSubject: invoices.emailSubject,
        emailBody: invoices.emailBody,
        createdAt: invoices.createdAt,
      })
      .from(invoices)
      .leftJoin(merchants, eq(invoices.merchantId, merchants.id))
      .where(eq(invoices.id, invId))
      .limit(1);

    if (!inv) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const invAttachments = await db
      .select()
      .from(attachments)
      .where(eq(attachments.invoiceId, invId));

    return NextResponse.json({
      invoice: inv,
      attachments: invAttachments,
    });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Failed to fetch invoice";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
