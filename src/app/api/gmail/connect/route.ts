import { NextResponse } from "next/server";
import { getComposio } from "@/lib/composio";

export async function POST() {
  try {
    const composio = getComposio();

    // Initiate Gmail connection via Composio
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const connectedAccounts = composio.connectedAccounts as any;
    const connectionRequest = await connectedAccounts.initiate({
      appName: "gmail",
      authMode: "OAUTH2",
      authConfig: {
        authConfigId: process.env.COMPOSIO_AUTH_CONFIG_ID!,
      },
      entityId: "default",
    });

    return NextResponse.json({
      redirectUrl: connectionRequest.redirectUrl,
      connectionStatus: connectionRequest.connectionStatus,
    });
  } catch (error: unknown) {
    console.error("Error connecting Gmail:", error);
    const message =
      error instanceof Error ? error.message : "Failed to connect Gmail";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
