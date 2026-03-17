import { NextRequest, NextResponse } from "next/server";
import { plaidClient } from "@/lib/plaid";
import { db } from "@/db";
import { plaidAccounts } from "@/db/schema";

export async function POST(req: NextRequest) {
  try {
    const { public_token, institution_name } = await req.json();

    const exchangeResponse = await plaidClient.itemPublicTokenExchange({
      public_token,
    });

    const { access_token, item_id } = exchangeResponse.data;

    // Get account info
    const accountsResponse = await plaidClient.accountsGet({
      access_token,
    });

    const plaidAccount = accountsResponse.data.accounts[0];

    const [account] = await db
      .insert(plaidAccounts)
      .values({
        name: plaidAccount?.name || "Personal Account",
        plaidAccessToken: access_token,
        plaidItemId: item_id,
        plaidAccountId: plaidAccount?.account_id || null,
        institutionName: institution_name || null,
      })
      .returning();

    return NextResponse.json({ account });
  } catch (error: unknown) {
    console.error("Error exchanging token:", error);
    const message =
      error instanceof Error ? error.message : "Failed to exchange token";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
