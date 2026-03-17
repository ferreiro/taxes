import { NextResponse } from "next/server";
import { db } from "@/db";
import { accounts } from "@/db/schema";

export async function GET() {
  try {
    const allAccounts = await db
      .select({
        id: accounts.id,
        mercuryAccountId: accounts.mercuryAccountId,
        name: accounts.name,
        type: accounts.type,
        createdAt: accounts.createdAt,
      })
      .from(accounts);

    return NextResponse.json({ accounts: allAccounts });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Failed to fetch accounts";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
