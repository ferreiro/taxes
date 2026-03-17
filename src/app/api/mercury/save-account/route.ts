import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { accounts } from "@/db/schema";

export async function POST(req: NextRequest) {
  try {
    const { mercuryAccountId, name, type } = await req.json();

    const [account] = await db
      .insert(accounts)
      .values({
        mercuryAccountId,
        name,
        type: type || null,
      })
      .onConflictDoNothing({ target: accounts.mercuryAccountId })
      .returning();

    return NextResponse.json({ account: account || { mercuryAccountId, name } });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Failed to save account";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
