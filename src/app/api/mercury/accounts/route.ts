import { NextResponse } from "next/server";
import { getAccounts } from "@/lib/mercury";

export async function GET() {
  try {
    const mercuryAccounts = await getAccounts();
    return NextResponse.json({ accounts: mercuryAccounts });
  } catch (error: unknown) {
    console.error("Error fetching Mercury accounts:", error);
    const message =
      error instanceof Error ? error.message : "Failed to fetch accounts";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
