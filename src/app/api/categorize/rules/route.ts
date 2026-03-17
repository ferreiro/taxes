import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { merchantRules, transactions } from "@/db/schema";
import { eq, sql } from "drizzle-orm";

// GET: List all merchant rules
export async function GET() {
  try {
    const rules = await db.select().from(merchantRules);
    return NextResponse.json({ rules });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Failed to fetch rules";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// PATCH: Approve/update a merchant rule
export async function PATCH(req: NextRequest) {
  try {
    const { ruleId, categoryId, approved } = await req.json();

    const [updated] = await db
      .update(merchantRules)
      .set({
        ...(categoryId !== undefined && { categoryId }),
        ...(approved !== undefined && { approved }),
      })
      .where(eq(merchantRules.id, ruleId))
      .returning();

    // If approved, apply to all matching uncategorized transactions
    if (approved && updated.categoryId) {
      await db
        .update(transactions)
        .set({ categoryId: updated.categoryId })
        .where(
          sql`${transactions.merchantDomain} = ${updated.merchantDomain} AND ${transactions.categoryId} IS NULL`
        );
    }

    return NextResponse.json({ rule: updated });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Failed to update rule";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
