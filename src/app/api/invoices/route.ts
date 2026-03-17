import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { invoices, merchants, attachments } from "@/db/schema";
import { eq, and, gte, lte, sql } from "drizzle-orm";

// GET: List invoices with filters
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const year =
      searchParams.get("year") || new Date().getFullYear().toString();
    const source = searchParams.get("source"); // email_sync | manual
    const status = searchParams.get("status"); // pending | paid | overdue
    const vendor = searchParams.get("vendor"); // exact match

    const conditions = [];

    if (year !== "all") {
      conditions.push(gte(invoices.issueDate, `${year}-01-01`));
      conditions.push(lte(invoices.issueDate, `${year}-12-31`));
    }

    if (source) {
      conditions.push(
        eq(invoices.source, source as "email_sync" | "manual")
      );
    }
    if (status) {
      conditions.push(
        eq(invoices.status, status as "pending" | "paid" | "overdue")
      );
    }
    if (vendor) {
      conditions.push(eq(invoices.vendor, vendor));
    }

    const results = await db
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
        emailSubject: invoices.emailSubject,
        createdAt: invoices.createdAt,
      })
      .from(invoices)
      .leftJoin(merchants, eq(invoices.merchantId, merchants.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(sql`${invoices.issueDate} DESC`);

    // Get attachment counts per invoice
    const invoiceIds = results.map((r) => r.id);
    let attachmentCounts: Record<number, number> = {};
    if (invoiceIds.length > 0) {
      const counts = await db
        .select({
          invoiceId: attachments.invoiceId,
          count: sql<number>`count(*)`.as("count"),
        })
        .from(attachments)
        .where(
          sql`${attachments.invoiceId} IN (${sql.join(
            invoiceIds.map((id) => sql`${id}`),
            sql`, `
          )})`
        )
        .groupBy(attachments.invoiceId);

      attachmentCounts = Object.fromEntries(
        counts.map((c) => [c.invoiceId!, c.count])
      );
    }

    const invoicesWithCounts = results.map((inv) => ({
      ...inv,
      attachmentCount: attachmentCounts[inv.id] || 0,
    }));

    return NextResponse.json({ invoices: invoicesWithCounts });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Failed to fetch invoices";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// POST: Add manual invoice
export async function POST(req: NextRequest) {
  try {
    const {
      vendor,
      invoiceNumber,
      amount,
      issueDate,
      dueDate,
      status,
    } = await req.json();

    const [inv] = await db
      .insert(invoices)
      .values({
        source: "manual",
        vendor,
        invoiceNumber: invoiceNumber || null,
        amount: Math.abs(amount),
        issueDate,
        dueDate: dueDate || null,
        status: status || "pending",
      })
      .returning();

    return NextResponse.json({ invoice: inv });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Failed to create invoice";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// PATCH: Update invoice
export async function PATCH(req: NextRequest) {
  try {
    const { id, status, invoiceNumber, vendor, amount, dueDate } =
      await req.json();

    const [updated] = await db
      .update(invoices)
      .set({
        ...(status !== undefined && { status }),
        ...(invoiceNumber !== undefined && { invoiceNumber }),
        ...(vendor !== undefined && { vendor }),
        ...(amount !== undefined && { amount: Math.abs(amount) }),
        ...(dueDate !== undefined && { dueDate }),
      })
      .where(eq(invoices.id, id))
      .returning();

    return NextResponse.json({ invoice: updated });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Failed to update invoice";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// DELETE: Remove invoice
export async function DELETE(req: NextRequest) {
  try {
    const { id } = await req.json();
    await db.delete(invoices).where(eq(invoices.id, id));
    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Failed to delete invoice";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
