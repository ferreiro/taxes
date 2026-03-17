import { getComposio } from "./composio";

// ── Types ───────────────────────────────────────────────────────

export interface GmailMessage {
  id: string;
  threadId: string;
  subject: string;
  from: string;
  date: string;
  snippet: string;
  body: string;
  attachments: Array<{
    attachmentId: string;
    filename: string;
    mimeType: string;
    size: number;
  }>;
}

// ── Get active Gmail connection ─────────────────────────────────

export async function getGmailConnection(): Promise<{
  connectedAccountId: string;
} | null> {
  const composio = getComposio();
  const connectedAccounts = await composio.connectedAccounts.list({
    appNames: "gmail",
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const active = connectedAccounts.items?.find(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (a: any) => a.status === "ACTIVE"
  );
  if (!active) return null;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { connectedAccountId: (active as any).id };
}

// ── Fetch emails via Composio (handles token refresh) ───────────

export async function fetchEmails(
  connectedAccountId: string,
  query: string,
  maxResults = 50,
  pageToken?: string
): Promise<{
  messages: GmailMessage[];
  nextPageToken?: string;
}> {
  const composio = getComposio();

  const result = await composio.actions.execute({
    actionName: "GMAIL_FETCH_EMAILS",
    requestBody: {
      connectedAccountId,
      input: {
        query,
        max_results: maxResults,
        verbose: true,
        include_payload: true,
        ...(pageToken ? { page_token: pageToken } : {}),
      },
    },
  });

  if (!result.successful) {
    throw new Error(result.error || "GMAIL_FETCH_EMAILS failed");
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const data = result.data as any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rawMessages = (data?.messages || []) as any[];

  const messages: GmailMessage[] = rawMessages.map((m) => {
    // Log raw attachment data for debugging
    if (m.attachmentList?.length) {
      console.log(
        `[Gmail] "${m.subject}" raw attachmentList:`,
        JSON.stringify(m.attachmentList, null, 2)
      );
    }

    return {
      id: m.messageId || "",
      threadId: m.threadId || "",
      subject: m.subject || "",
      from: m.sender || "",
      date: m.messageTimestamp || "",
      snippet: m.preview?.snippet || "",
      body: m.messageText || "",
      attachments: (m.attachmentList || [])
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        .filter((a: any) => a.attachmentId && a.filename)
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        .map((a: any) => ({
          attachmentId: a.attachmentId,
          filename: a.filename,
          mimeType: a.mimeType || "application/octet-stream",
          size: a.size || 0,
        })),
    };
  });

  return {
    messages,
    nextPageToken: data?.nextPageToken || undefined,
  };
}

// ── Download attachment via Composio ────────────────────────────

export async function getAttachment(
  connectedAccountId: string,
  messageId: string,
  attachmentId: string,
  fileName: string
): Promise<string | null> {
  const composio = getComposio();

  const result = await composio.actions.execute({
    actionName: "GMAIL_GET_ATTACHMENT",
    requestBody: {
      connectedAccountId,
      input: {
        message_id: messageId,
        attachment_id: attachmentId,
        file_name: fileName,
      },
    },
  });

  if (!result.successful) {
    throw new Error(result.error || "GMAIL_GET_ATTACHMENT failed");
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const data = result.data as any;

  // Composio returns { file: { s3url, mimetype, name } } — download from the temp URL
  const s3url = data?.file?.s3url || data?.file?.url || data?.s3url || data?.url;
  if (s3url) {
    console.log(`[Gmail] Attachment "${fileName}" downloading from temp URL...`);
    const res = await fetch(s3url);
    if (!res.ok) {
      throw new Error(`Failed to download attachment from temp URL: ${res.status}`);
    }
    const buf = Buffer.from(await res.arrayBuffer());
    console.log(`[Gmail] Attachment "${fileName}" downloaded ${buf.length} bytes`);
    return buf.toString("base64");
  }

  // Fallback: inline base64 data
  const raw =
    (typeof data?.file === "string" ? data.file : null) ||
    data?.data ||
    data?.content ||
    data?.attachmentData ||
    data?.file_data ||
    (typeof data === "string" ? data : null);

  if (!raw) {
    const sample = JSON.stringify(data, null, 2);
    console.log(`[Gmail] Attachment "${fileName}" FULL response (first 1000 chars):`, sample.substring(0, 1000));
  }

  return raw;
}
