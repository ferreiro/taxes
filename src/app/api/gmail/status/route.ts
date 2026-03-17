import { NextResponse } from "next/server";
import { getComposio } from "@/lib/composio";

export async function GET() {
  try {
    const composio = getComposio();

    const connectedAccounts = await composio.connectedAccounts.list({
      appNames: "gmail",
    });

    const allAccounts = (connectedAccounts.items || []).map((acc) => ({
      id: acc.id,
      status: acc.status, // "ACTIVE", "EXPIRED", etc.
    }));

    // Only care about the best usable account
    const activeAccount = allAccounts.find((a) => a.status === "ACTIVE");

    return NextResponse.json({
      connected: allAccounts.length > 0,
      active: !!activeAccount,
      status: activeAccount ? "ACTIVE" : allAccounts[0]?.status || null,
      accountId: activeAccount?.id || allAccounts[0]?.id || null,
      totalConnections: allAccounts.length,
    });
  } catch (error: unknown) {
    console.error("Error checking Gmail status:", error);
    const message =
      error instanceof Error ? error.message : "Failed to check Gmail status";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
