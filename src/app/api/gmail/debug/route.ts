import { NextResponse } from "next/server";
import { getComposio } from "@/lib/composio";

export async function GET() {
  try {
    const composio = getComposio();

    const connectedAccounts = await composio.connectedAccounts.list({
      appNames: "gmail",
    });

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const activeAccount = connectedAccounts.items?.find(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (a: any) => a.status === "ACTIVE"
    );
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const connectedAccountId = (activeAccount as any)?.id;

    let authInfo = null;
    if (connectedAccountId) {
      const account = await composio.connectedAccounts.get({
        connectedAccountId,
      });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const acc = account as any;
      const cp = acc.connectionParams || {};
      authInfo = {
        hasRefreshToken: !!cp.refresh_token,
        // Check if authConfig has client creds
        authConfigKeys: acc.authConfig ? Object.keys(acc.authConfig) : null,
        authConfig: acc.authConfig,
        // Check headers for existing Bearer
        headersKeys: cp.headers ? Object.keys(cp.headers) : null,
        // Check extra_data
        extraDataKeys: cp.extra_data ? Object.keys(cp.extra_data) : null,
        extraData: cp.extra_data,
      };
    }

    // Also check integration
    let integrationInfo = null;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const integrationId = (activeAccount as any)?.integrationId;
    if (integrationId) {
      try {
        const integration = await composio.integrations.get({
          integrationId,
        });
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const intg = integration as any;
        integrationInfo = {
          keys: Object.keys(intg),
          authScheme: intg.authScheme,
          authConfigKeys: intg.authConfig ? Object.keys(intg.authConfig) : null,
          // Redact sensitive values but show structure
          hasClientId: !!(intg.authConfig?.client_id),
          hasClientSecret: !!(intg.authConfig?.client_secret),
        };
      } catch (e) {
        integrationInfo = { error: String(e) };
      }
    }

    return NextResponse.json({
      connectedAccountId,
      authInfo,
      integrationInfo,
    });
  } catch (error: unknown) {
    console.error("Gmail debug error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Debug failed" },
      { status: 500 }
    );
  }
}
