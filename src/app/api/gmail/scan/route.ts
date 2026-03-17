import { NextRequest, NextResponse } from "next/server";
import {
  getGmailConnection,
  fetchEmails,
  getAttachment,
  type GmailMessage,
} from "@/lib/gmail";
import { extractExpenseFromEmail } from "@/lib/groq";
import { findOrCreateMerchantFromEmail } from "@/lib/merchants";
import { db } from "@/db";
import {
  transactions,
  processedEmails,
  emailScanStatus,
  attachments,
  invoices,
  scanLogs,
} from "@/db/schema";
import { eq, desc, inArray, sql } from "drizzle-orm";
import { writeFile, mkdir } from "fs/promises";
import { join } from "path";

// How many emails to process per tick (each GET poll triggers one tick)
const BATCH_SIZE = 20;

function getSearchQueries(year: string) {
  const dateRange = `after:${year}/01/01 before:${year}/12/31`;
  return [
    `has:attachment filename:pdf ${dateRange}`,
    `has:attachment invoice ${dateRange}`,
    `has:attachment receipt ${dateRange}`,
    `has:attachment payment confirmation ${dateRange}`,
  ];
}

// ── DB helpers ──────────────────────────────────────────────────

async function getOrCreateScanStatus() {
  const [existing] = await db.select().from(emailScanStatus).limit(1);
  if (existing) return existing;
  const [created] = await db
    .insert(emailScanStatus)
    .values({ status: "idle" })
    .returning();
  return created;
}

type ScanUpdates = Partial<{
  status: "idle" | "running" | "completed" | "error";
  totalProcessed: number;
  totalFound: number;
  totalSkipped: number;
  year: string | null;
  currentQueryIndex: number;
  currentPageToken: string | null;
  pendingMessageIds: string | null;
  lastMessageDate: string | null;
  lastError: string | null;
  startedAt: string | null;
  completedAt: string | null;
}>;

async function updateScanStatus(updates: ScanUpdates) {
  const scan = await getOrCreateScanStatus();
  await db
    .update(emailScanStatus)
    .set({ ...updates, updatedAt: new Date().toISOString() })
    .where(eq(emailScanStatus.id, scan.id));
}

async function scanLog(level: "info" | "warn" | "error", message: string) {
  console.log(
    `[Gmail Scan] [${level.toUpperCase()}] ${message}`
  );
  try {
    await db.insert(scanLogs).values({ level, message });
  } catch {
    // Don't let log failures break the scan
  }
}

// ── Process a single email ──────────────────────────────────────

async function processEmail(
  connectedAccountId: string,
  email: GmailMessage
): Promise<{ processed: boolean; found: boolean; skipped: boolean }> {
  const messageId = email.id;

  // Check if already processed
  const [existing] = await db
    .select()
    .from(processedEmails)
    .where(eq(processedEmails.messageId, messageId))
    .limit(1);

  if (existing) {
    return { processed: false, found: false, skipped: true };
  }

  const content = [
    `From: ${email.from}`,
    `Subject: ${email.subject}`,
    `Date: ${email.date}`,
    "",
    email.body || email.snippet,
  ].join("\n");

  let extractedAmount: number | null = null;
  let extractedMerchant: string | null = null;
  let invoiceId: number | null = null;
  let foundExpense = false;

  try {
    const expense = await extractExpenseFromEmail(content);

    if (expense.isBusinessExpense && expense.amount) {
      foundExpense = true;
      extractedAmount = expense.amount;
      extractedMerchant = expense.merchant;

      // Thread-based dedup: skip if another email in the same thread
      // already created an invoice (avoids duplicate invoices from
      // reply chains like "payment confirmed" → "receipt attached").
      if (email.threadId) {
        const [threadDupe] = await db
          .select({ invoiceId: processedEmails.invoiceId })
          .from(processedEmails)
          .where(eq(processedEmails.threadId, email.threadId))
          .limit(1);

        if (threadDupe?.invoiceId) {
          await scanLog(
            "info",
            `Skipping thread duplicate: "${email.subject}" ($${expense.amount}) — invoice already exists from same thread`
          );
          await db
            .insert(processedEmails)
            .values({
              messageId,
              threadId: email.threadId || null,
              from: email.from || null,
              subject: email.subject || null,
              snippet: email.snippet || null,
              body: email.body || null,
              emailDate: email.date || null,
              hasTransaction: false,
              extractedAmount,
              extractedMerchant,
            })
            .onConflictDoNothing({ target: processedEmails.messageId });
          return { processed: true, found: false, skipped: false };
        }
      }

      // Resolve merchant
      let merchantId: number | null = null;
      if (email.from) {
        const merchant = await findOrCreateMerchantFromEmail(
          email.from,
          expense.merchant
        );
        if (merchant) {
          merchantId = merchant.id;
        }
      }

      let txnDate = expense.date;
      if (!txnDate && email.date) {
        try {
          txnDate = new Date(email.date).toISOString().split("T")[0];
        } catch {
          txnDate = null;
        }
      }

      if (txnDate) {
        // Only create an invoice — bank is the source of truth for transactions.
        // The invoice-matching system will link this to the real bank transaction.
        const [createdInvoice] = await db
          .insert(invoices)
          .values({
            source: "email_sync",
            vendor:
              expense.merchant || email.subject || "Unknown Vendor",
            amount: expense.amount,
            issueDate: txnDate,
            status: "pending",
            merchantId,
            transactionId: null, // Will be linked via invoice matching
            emailMessageId: messageId,
            emailFrom: email.from || null,
            emailSubject: email.subject || null,
            emailBody: email.body || email.snippet || null,
          })
          .returning();

        if (createdInvoice) {
          invoiceId = createdInvoice.id;

          await scanLog(
            "info",
            `Invoice: $${expense.amount} from ${expense.merchant || email.from} — "${email.subject}"`
          );

          // Download attachments (PDFs, images — skip inline/tiny)
          if (email.attachments.length > 0) {
            await scanLog(
              "info",
              `${email.attachments.length} attachment(s): ${email.attachments.map((a) => `${a.filename} [${a.mimeType}]`).join(", ")}`
            );
          }

          const downloadableAttachments = email.attachments.filter(
            (a) =>
              a.mimeType === "application/pdf" ||
              a.mimeType?.startsWith("image/") ||
              a.filename?.toLowerCase().endsWith(".pdf") ||
              a.filename?.toLowerCase().endsWith(".png") ||
              a.filename?.toLowerCase().endsWith(".jpg") ||
              a.filename?.toLowerCase().endsWith(".jpeg")
          );

          await scanLog("info", `Downloading ${downloadableAttachments.length} attachment(s)...`);

          for (const att of downloadableAttachments) {
            try {
              const base64Data = await getAttachment(
                connectedAccountId,
                messageId,
                att.attachmentId,
                att.filename
              );

              if (!base64Data) {
                await scanLog("warn", `Attachment "${att.filename}" returned no data — skipping`);
                continue;
              }
              const uploadsDir = join(
                process.cwd(),
                "uploads",
                `invoice_${createdInvoice.id}`
              );
              await mkdir(uploadsDir, { recursive: true });
              const filePath = join(uploadsDir, att.filename);
              await writeFile(filePath, Buffer.from(base64Data, "base64"));

              await db.insert(attachments).values({
                transactionId: null,
                invoiceId: createdInvoice.id,
                filename: att.filename,
                mimeType: att.mimeType,
                filePath,
                size: att.size || null,
                emailMessageId: messageId,
              });

              await scanLog("info", `Attachment saved: ${att.filename}`);
            } catch (attErr) {
              await scanLog(
                "error",
                `Attachment download failed for "${att.filename}": ${attErr instanceof Error ? attErr.message : String(attErr)}`
              );
            }
          }
        }
      }
    }
  } catch (err) {
    await scanLog(
      "error",
      `Failed to process "${email.subject}": ${err instanceof Error ? err.message : String(err)}`
    );
  }

  // Store for search regardless
  await db
    .insert(processedEmails)
    .values({
      messageId,
      threadId: email.threadId || null,
      from: email.from || null,
      subject: email.subject || null,
      snippet: email.snippet || null,
      body: email.body || null,
      emailDate: email.date || null,
      hasTransaction: false,
      extractedAmount,
      extractedMerchant,
      transactionId: null,
      invoiceId,
    })
    .onConflictDoNothing({ target: processedEmails.messageId });

  return { processed: true, found: foundExpense, skipped: false };
}

// ── Process one batch (called from GET) ─────────────────────────

async function processBatch(): Promise<void> {
  const scan = await getOrCreateScanStatus();
  if (scan.status !== "running" || !scan.year) return;

  const connection = await getGmailConnection();
  if (!connection) {
    await scanLog("error", "No active Gmail connection");
    await updateScanStatus({ status: "error", lastError: "No active Gmail connection" });
    return;
  }

  const { connectedAccountId } = connection;
  const queries = getSearchQueries(scan.year);

  let { totalProcessed, totalFound, totalSkipped, currentQueryIndex } = scan;
  let currentPageToken = scan.currentPageToken;

  // Find next query that has results
  while (currentQueryIndex < queries.length) {
    const query = queries[currentQueryIndex];

    try {
      if (!currentPageToken) {
        await scanLog(
          "info",
          `[Query ${currentQueryIndex + 1}/${queries.length}] "${query}"`
        );
      }

      // Fetch full messages directly (Composio handles auth/refresh)
      const result = await fetchEmails(
        connectedAccountId,
        query,
        BATCH_SIZE,
        currentPageToken || undefined
      );

      if (result.messages.length === 0) {
        if (!currentPageToken) {
          await scanLog("info", `[Query ${currentQueryIndex + 1}] No emails found`);
        }
        currentQueryIndex++;
        currentPageToken = null;
        continue;
      }

      await scanLog(
        "info",
        `[Query ${currentQueryIndex + 1}] Fetched ${result.messages.length} emails${result.nextPageToken ? " (more pages)" : " (last page)"}`
      );

      // Process this batch of full messages
      for (const email of result.messages) {
        try {
          const r = await processEmail(connectedAccountId, email);
          if (r.processed) totalProcessed++;
          if (r.found) totalFound++;
          if (r.skipped) totalSkipped++;
        } catch (err) {
          await scanLog(
            "error",
            `Error: ${err instanceof Error ? err.message : String(err)}`
          );
          totalProcessed++;
        }
      }

      // Save progress with next page token
      currentPageToken = result.nextPageToken || null;
      if (!currentPageToken) {
        currentQueryIndex++;
      }

      await updateScanStatus({
        totalProcessed,
        totalFound,
        totalSkipped,
        currentQueryIndex,
        currentPageToken,
        pendingMessageIds: null,
      });
      return; // One batch per tick
    } catch (err) {
      await scanLog(
        "error",
        `Query failed: ${err instanceof Error ? err.message : String(err)}`
      );
      currentQueryIndex++;
      currentPageToken = null;
    }
  }

  // All queries exhausted
  await scanLog(
    "info",
    `Scan complete! Processed: ${totalProcessed}, Expenses: ${totalFound}, Skipped: ${totalSkipped}`
  );
  await updateScanStatus({
    status: "completed",
    totalProcessed,
    totalFound,
    totalSkipped,
    currentQueryIndex,
    currentPageToken: null,
    pendingMessageIds: null,
    completedAt: new Date().toISOString(),
  });
}

// ── POST: Start a scan ──────────────────────────────────────────

export async function POST(req: NextRequest) {
  try {
    const { year, rescan } = await req.json();

    if (!year) {
      return NextResponse.json(
        { error: "year is required" },
        { status: 400 }
      );
    }

    const scan = await getOrCreateScanStatus();
    if (scan.status === "running") {
      return NextResponse.json(
        { error: "Scan already running" },
        { status: 409 }
      );
    }

    // Verify we have an active Gmail connection
    const connection = await getGmailConnection();
    if (!connection) {
      return NextResponse.json(
        { error: "No active Gmail connection — please reconnect in onboarding." },
        { status: 400 }
      );
    }

    // Clear previous logs
    await db.delete(scanLogs);

    // If rescan, clear previously processed emails so they get re-analyzed
    if (rescan) {
      await scanLog("warn", `Full rescan requested for ${year} — clearing previous data`);
      // Delete in FK-safe order: children first, then parents
      // 1. Attachments referencing gmail transactions or email_sync invoices
      await db.delete(attachments).where(
        inArray(attachments.transactionId,
          db.select({ id: transactions.id }).from(transactions).where(eq(transactions.source, "gmail"))
        )
      );
      await db.delete(attachments).where(
        inArray(attachments.invoiceId,
          db.select({ id: invoices.id }).from(invoices).where(eq(invoices.source, "email_sync"))
        )
      );
      // 2. Processed emails (references both transactions and invoices)
      await db.delete(processedEmails);
      // 3. Invoices (references transactions)
      await db.delete(invoices).where(eq(invoices.source, "email_sync"));
      // 4. Transactions (parent)
      await db.delete(transactions).where(eq(transactions.source, "gmail"));
      await scanLog("info", `Cleared previous scan data. Starting fresh scan for ${year}`);
    } else {
      await scanLog("info", `Starting scan for year ${year}`);
    }

    // Reset scan state
    await updateScanStatus({
      status: "running",
      totalProcessed: 0,
      totalFound: 0,
      totalSkipped: 0,
      year,
      currentQueryIndex: 0,
      currentPageToken: null,
      pendingMessageIds: null,
      startedAt: new Date().toISOString(),
      completedAt: null,
      lastError: null,
    });

    // Process first batch immediately
    await processBatch();

    return NextResponse.json({ message: "Scan started", year });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Failed to start scan";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// ── GET: Check progress + process next batch ────────────────────

export async function GET() {
  try {
    const scan = await getOrCreateScanStatus();

    // If scan is running, process another batch
    if (scan.status === "running") {
      // Don't await — let it run while we return current status
      processBatch().catch((err) => {
        console.error("[Gmail Scan] Batch error:", err);
        scanLog(
          "error",
          `Batch error: ${err instanceof Error ? err.message : String(err)}`
        );
      });
    }

    const [processedCount] = await db
      .select({ count: processedEmails.id })
      .from(processedEmails);

    const logs = await db
      .select()
      .from(scanLogs)
      .orderBy(desc(scanLogs.id))
      .limit(50);

    const queries = scan.year ? getSearchQueries(scan.year) : [];

    return NextResponse.json({
      ...scan,
      totalEmailsInDb: processedCount?.count || 0,
      isRunning: scan.status === "running",
      totalQueries: queries.length,
      logs: logs.reverse(),
    });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Failed to get scan status";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// ── DELETE: Stop a running scan ─────────────────────────────────

export async function DELETE() {
  try {
    await updateScanStatus({
      status: "idle",
      pendingMessageIds: null,
      currentPageToken: null,
    });
    await scanLog("warn", "Scan stopped by user");
    return NextResponse.json({ message: "Scan stopped" });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Failed to stop scan";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
