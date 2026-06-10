import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { transactions, categories, merchants, merchantRules } from "@/db/schema";
import { eq, and, gte, lte, sql, ne } from "drizzle-orm";

// GET: List transactions with filters
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const year = searchParams.get("year") || new Date().getFullYear().toString();
    const month = searchParams.get("month"); // 01-12 (optional)
    const type = searchParams.get("type"); // income | expense
    const source = searchParams.get("source"); // bank | gmail | manual
    const categoryId = searchParams.get("categoryId");
    const description = searchParams.get("description"); // exact match
    const merchantDomain = searchParams.get("merchantDomain"); // exact match
    const status = searchParams.get("status"); // completed | failed

    const conditions = [];

    // By default exclude failed transactions unless explicitly requested
    if (status) {
      conditions.push(eq(transactions.status, status as "completed" | "failed" | "pending"));
    } else {
      conditions.push(ne(transactions.status, "failed"));
    }

    if (year !== "all") {
      if (month) {
        const m = month.padStart(2, "0");
        const startDate = `${year}-${m}-01`;
        const nextMonth = parseInt(m) === 12 ? 1 : parseInt(m) + 1;
        const nextYear = parseInt(m) === 12 ? parseInt(year) + 1 : parseInt(year);
        const endDate = `${nextYear}-${String(nextMonth).padStart(2, "0")}-01`;
        conditions.push(gte(transactions.date, startDate));
        conditions.push(sql`${transactions.date} < ${endDate}`);
      } else {
        conditions.push(gte(transactions.date, `${year}-01-01`));
        conditions.push(lte(transactions.date, `${year}-12-31`));
      }
    }

    if (type) {
      conditions.push(eq(transactions.type, type as "income" | "expense"));
    }
    if (source) {
      conditions.push(
        eq(transactions.source, source as "bank" | "gmail" | "manual")
      );
    }
    if (categoryId) {
      conditions.push(eq(transactions.categoryId, parseInt(categoryId)));
    }
    if (description) {
      conditions.push(eq(transactions.description, description));
    }
    if (merchantDomain) {
      conditions.push(eq(transactions.merchantDomain, merchantDomain));
    }

    const results = await db
      .select({
        id: transactions.id,
        date: transactions.date,
        description: transactions.description,
        amount: transactions.amount,
        type: transactions.type,
        categoryId: transactions.categoryId,
        categoryName: categories.name,
        categoryColor: categories.color,
        status: transactions.status,
        source: transactions.source,
        merchantDomain: transactions.merchantDomain,
        merchantId: transactions.merchantId,
        merchantName: merchants.name,
        merchantWebsite: merchants.website,
        merchantNotes: merchants.notes,
      })
      .from(transactions)
      .leftJoin(categories, eq(transactions.categoryId, categories.id))
      .leftJoin(merchants, eq(transactions.merchantId, merchants.id))
      .where(and(...conditions))
      .orderBy(sql`${transactions.date} DESC`);

    return NextResponse.json({ transactions: results });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Failed to fetch transactions";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// POST: Add manual transaction
export async function POST(req: NextRequest) {
  try {
    const { date, description, amount, type, categoryId, merchantDomain } =
      await req.json();

    const [txn] = await db
      .insert(transactions)
      .values({
        date,
        description,
        amount: Math.abs(amount),
        type,
        categoryId: categoryId || null,
        source: "manual",
        merchantDomain: merchantDomain || null,
      })
      .returning();

    return NextResponse.json({ transaction: txn });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Failed to create transaction";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// PATCH: Update transaction (category, etc.)
// When category changes on a transaction with a merchantDomain:
//   1. Bulk-update all transactions with the same merchantDomain
//   2. Upsert an approved merchantRule so future transactions auto-categorize
export async function PATCH(req: NextRequest) {
  try {
    const { id, categoryId, type, description, amount } = await req.json();

    const [updated] = await db
      .update(transactions)
      .set({
        ...(categoryId !== undefined && { categoryId }),
        ...(type !== undefined && { type }),
        ...(description !== undefined && { description }),
        ...(amount !== undefined && { amount: Math.abs(amount) }),
      })
      .where(eq(transactions.id, id))
      .returning();

    let bulkUpdated = 0;

    // If category was changed and transaction has a merchantDomain,
    // propagate to all matching transactions and upsert the rule
    if (categoryId !== undefined && updated.merchantDomain) {
      const domain = updated.merchantDomain;

      // Bulk-update all other transactions with same merchantDomain
      const result = await db
        .update(transactions)
        .set({ categoryId })
        .where(
          and(
            eq(transactions.merchantDomain, domain),
            ne(transactions.id, id)
          )
        );
      bulkUpdated = result.changes;

      // Upsert approved merchant rule for future transactions
      await db
        .insert(merchantRules)
        .values({
          merchantDomain: domain,
          categoryId,
          approved: true,
        })
        .onConflictDoUpdate({
          target: merchantRules.merchantDomain,
          set: { categoryId, approved: true },
        });
    }

    return NextResponse.json({ transaction: updated, bulkUpdated });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Failed to update transaction";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// DELETE: Remove a transaction
export async function DELETE(req: NextRequest) {
  try {
    const { id } = await req.json();
    await db.delete(transactions).where(eq(transactions.id, id));
    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Failed to delete transaction";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
