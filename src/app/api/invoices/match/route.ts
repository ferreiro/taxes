import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import {
  invoices,
  transactions,
  merchants,
  invoiceMatches,
} from "@/db/schema";
import { eq, and, isNull, gte, lte, sql, not, inArray } from "drizzle-orm";
import { matchInvoiceToTransaction } from "@/lib/groq";

// GET: Return pending match suggestions
export async function GET(req: NextRequest) {
  try {
    const countOnly = new URL(req.url).searchParams.get("count") === "true";

    const pending = await db
      .select({
        id: invoiceMatches.id,
        confidence: invoiceMatches.confidence,
        reasoning: invoiceMatches.reasoning,
        status: invoiceMatches.status,
        createdAt: invoiceMatches.createdAt,
        // Invoice fields
        invoiceId: invoices.id,
        invoiceVendor: invoices.vendor,
        invoiceAmount: invoices.amount,
        invoiceDate: invoices.issueDate,
        invoiceNumber: invoices.invoiceNumber,
        invoiceSource: invoices.source,
        // Transaction fields
        transactionId: transactions.id,
        transactionDescription: transactions.description,
        transactionAmount: transactions.amount,
        transactionDate: transactions.date,
        transactionSource: transactions.source,
        merchantName: merchants.name,
        merchantDomain: merchants.domain,
      })
      .from(invoiceMatches)
      .innerJoin(invoices, eq(invoiceMatches.invoiceId, invoices.id))
      .innerJoin(
        transactions,
        eq(invoiceMatches.transactionId, transactions.id)
      )
      .leftJoin(merchants, eq(transactions.merchantId, merchants.id))
      .where(eq(invoiceMatches.status, "pending"))
      .orderBy(sql`${invoiceMatches.confidence} DESC`);

    if (countOnly) {
      return NextResponse.json({ count: pending.length });
    }

    return NextResponse.json({ matches: pending });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Failed to fetch matches";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// POST: Generate match suggestions for unlinked invoices
export async function POST() {
  try {
    // Find invoices that don't have a transaction linked and don't have a pending match
    const existingMatchInvoiceIds = await db
      .select({ invoiceId: invoiceMatches.invoiceId })
      .from(invoiceMatches)
      .where(eq(invoiceMatches.status, "pending"));

    const excludeIds = existingMatchInvoiceIds.map((r) => r.invoiceId);

    // Also exclude invoices that already have a transactionId
    const conditions = [isNull(invoices.transactionId)];
    if (excludeIds.length > 0) {
      conditions.push(not(inArray(invoices.id, excludeIds)));
    }

    const unlinkedInvoices = await db
      .select({
        id: invoices.id,
        vendor: invoices.vendor,
        amount: invoices.amount,
        issueDate: invoices.issueDate,
        invoiceNumber: invoices.invoiceNumber,
        merchantId: invoices.merchantId,
      })
      .from(invoices)
      .where(and(...conditions));

    if (unlinkedInvoices.length === 0) {
      return NextResponse.json({ matched: 0, message: "No unlinked invoices" });
    }

    // Also get IDs of transactions already linked to invoices (to exclude them)
    const linkedTxIds = await db
      .select({ transactionId: invoices.transactionId })
      .from(invoices)
      .where(not(isNull(invoices.transactionId)));
    const excludeTxIds = linkedTxIds
      .map((r) => r.transactionId)
      .filter((id): id is number => id !== null);

    let matched = 0;

    for (const inv of unlinkedInvoices) {
      // Calculate date window: ±45 days from invoice date
      const invoiceDate = new Date(inv.issueDate);
      const before = new Date(invoiceDate);
      before.setDate(before.getDate() - 45);
      const after = new Date(invoiceDate);
      after.setDate(after.getDate() + 45);

      const beforeStr = before.toISOString().split("T")[0];
      const afterStr = after.toISOString().split("T")[0];

      // Amount within 10%
      const minAmount = inv.amount * 0.9;
      const maxAmount = inv.amount * 1.1;

      // Find candidate transactions
      const txConditions = [
        gte(transactions.date, beforeStr),
        lte(transactions.date, afterStr),
        // Match absolute amount (transactions can be negative for expenses)
        sql`abs(${transactions.amount}) >= ${minAmount}`,
        sql`abs(${transactions.amount}) <= ${maxAmount}`,
      ];

      if (excludeTxIds.length > 0) {
        txConditions.push(not(inArray(transactions.id, excludeTxIds)));
      }

      const candidates = await db
        .select({
          id: transactions.id,
          date: transactions.date,
          description: transactions.description,
          amount: transactions.amount,
          merchantName: merchants.name,
          merchantDomain: merchants.domain,
        })
        .from(transactions)
        .leftJoin(merchants, eq(transactions.merchantId, merchants.id))
        .where(and(...txConditions))
        .limit(10);

      if (candidates.length === 0) continue;

      // Call AI to pick the best match
      const result = await matchInvoiceToTransaction(
        {
          vendor: inv.vendor,
          amount: inv.amount,
          issueDate: inv.issueDate,
          invoiceNumber: inv.invoiceNumber,
        },
        candidates.map((c) => ({
          id: c.id,
          date: c.date,
          description: c.description,
          amount: c.amount,
          merchantName: c.merchantName,
          merchantDomain: c.merchantDomain,
        }))
      );

      if (result.matchedTransactionId && result.confidence >= 0.4) {
        await db.insert(invoiceMatches).values({
          invoiceId: inv.id,
          transactionId: result.matchedTransactionId,
          confidence: result.confidence,
          reasoning: result.reasoning,
        });
        matched++;
      }
    }

    return NextResponse.json({
      matched,
      total: unlinkedInvoices.length,
    });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Failed to generate matches";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
