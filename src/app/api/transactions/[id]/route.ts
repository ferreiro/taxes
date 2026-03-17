import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { transactions, categories, attachments, merchants } from "@/db/schema";
import { eq } from "drizzle-orm";
import { findOrCreateMerchant } from "@/lib/merchants";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const txnId = parseInt(id);

    const [txn] = await db
      .select({
        id: transactions.id,
        date: transactions.date,
        description: transactions.description,
        amount: transactions.amount,
        type: transactions.type,
        categoryId: transactions.categoryId,
        categoryName: categories.name,
        categoryColor: categories.color,
        source: transactions.source,
        merchantDomain: transactions.merchantDomain,
        merchantId: transactions.merchantId,
        merchantName: merchants.name,
        merchantWebsite: merchants.website,
        accountId: transactions.accountId,
        notes: transactions.notes,
        kind: transactions.kind,
        externalId: transactions.externalId,
        rawData: transactions.rawData,
        createdAt: transactions.createdAt,
      })
      .from(transactions)
      .leftJoin(categories, eq(transactions.categoryId, categories.id))
      .leftJoin(merchants, eq(transactions.merchantId, merchants.id))
      .where(eq(transactions.id, txnId))
      .limit(1);

    if (!txn) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const txnAttachments = await db
      .select()
      .from(attachments)
      .where(eq(attachments.transactionId, txnId));

    return NextResponse.json({
      transaction: txn,
      attachments: txnAttachments,
    });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Failed to fetch transaction";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const txnId = parseInt(id);
    const body = await req.json();

    const updates: Record<string, unknown> = {};

    // Update merchant by name
    if ("merchantName" in body) {
      if (body.merchantName) {
        const merchant = await findOrCreateMerchant(body.merchantName);
        updates.merchantId = merchant.id;
        updates.merchantDomain = merchant.domain;
      } else {
        // Clear merchant
        updates.merchantId = null;
        updates.merchantDomain = null;
      }
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json({ error: "No valid fields to update" }, { status: 400 });
    }

    await db
      .update(transactions)
      .set(updates)
      .where(eq(transactions.id, txnId));

    // Return the updated transaction with joins
    const [txn] = await db
      .select({
        id: transactions.id,
        date: transactions.date,
        description: transactions.description,
        amount: transactions.amount,
        type: transactions.type,
        categoryId: transactions.categoryId,
        categoryName: categories.name,
        categoryColor: categories.color,
        source: transactions.source,
        merchantDomain: transactions.merchantDomain,
        merchantId: transactions.merchantId,
        merchantName: merchants.name,
        merchantWebsite: merchants.website,
        accountId: transactions.accountId,
        notes: transactions.notes,
        kind: transactions.kind,
        externalId: transactions.externalId,
        rawData: transactions.rawData,
        createdAt: transactions.createdAt,
      })
      .from(transactions)
      .leftJoin(categories, eq(transactions.categoryId, categories.id))
      .leftJoin(merchants, eq(transactions.merchantId, merchants.id))
      .where(eq(transactions.id, txnId))
      .limit(1);

    return NextResponse.json({ transaction: txn });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Failed to update transaction";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
