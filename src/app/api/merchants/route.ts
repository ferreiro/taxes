import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { merchants } from "@/db/schema";
import { eq } from "drizzle-orm";

export async function GET() {
  try {
    const allMerchants = await db
      .select({
        id: merchants.id,
        name: merchants.name,
        domain: merchants.domain,
        website: merchants.website,
      })
      .from(merchants)
      .orderBy(merchants.name);

    return NextResponse.json({ merchants: allMerchants });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to fetch merchants";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// PATCH: Update merchant (notes, etc.)
export async function PATCH(req: NextRequest) {
  try {
    const { id, notes } = await req.json();

    if (!id) {
      return NextResponse.json({ error: "Merchant id is required" }, { status: 400 });
    }

    const [updated] = await db
      .update(merchants)
      .set({
        ...(notes !== undefined && { notes }),
      })
      .where(eq(merchants.id, id))
      .returning();

    if (!updated) {
      return NextResponse.json({ error: "Merchant not found" }, { status: 404 });
    }

    return NextResponse.json({ merchant: updated });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to update merchant";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
