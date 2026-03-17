import { NextResponse } from "next/server";
import { db } from "@/db";
import { plaidAccounts } from "@/db/schema";

export async function GET() {
  try {
    const allAccounts = await db
      .select({
        id: plaidAccounts.id,
        name: plaidAccounts.name,
        institutionName: plaidAccounts.institutionName,
        createdAt: plaidAccounts.createdAt,
      })
      .from(plaidAccounts);

    return NextResponse.json({ accounts: allAccounts });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Failed to fetch accounts";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
