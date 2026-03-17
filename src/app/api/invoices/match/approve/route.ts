import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { invoices, invoiceMatches } from "@/db/schema";
import { eq } from "drizzle-orm";

// POST: Approve or reject a match suggestion
export async function POST(req: NextRequest) {
  try {
    const { matchId, action } = (await req.json()) as {
      matchId: number;
      action: "approve" | "reject";
    };

    if (!matchId || !["approve", "reject"].includes(action)) {
      return NextResponse.json(
        { error: "matchId and action (approve|reject) required" },
        { status: 400 }
      );
    }

    // Get the match
    const [match] = await db
      .select()
      .from(invoiceMatches)
      .where(eq(invoiceMatches.id, matchId));

    if (!match) {
      return NextResponse.json({ error: "Match not found" }, { status: 404 });
    }

    if (match.status !== "pending") {
      return NextResponse.json(
        { error: "Match already processed" },
        { status: 400 }
      );
    }

    // Update match status
    await db
      .update(invoiceMatches)
      .set({ status: action === "approve" ? "approved" : "rejected" })
      .where(eq(invoiceMatches.id, matchId));

    // If approved, link the invoice to the transaction and mark as paid
    if (action === "approve") {
      await db
        .update(invoices)
        .set({
          transactionId: match.transactionId,
          status: "paid",
        })
        .where(eq(invoices.id, match.invoiceId));
    }

    return NextResponse.json({ success: true, action });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Failed to process match";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
