import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { processedEmails } from "@/db/schema";
import { sql, and, gte, lte, like, or } from "drizzle-orm";

// GET: Search/list synced emails
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const year =
      searchParams.get("year") || new Date().getFullYear().toString();
    const q = searchParams.get("q"); // search query
    const hasExpense = searchParams.get("hasExpense"); // "true" | "false"
    const limit = parseInt(searchParams.get("limit") || "100");
    const offset = parseInt(searchParams.get("offset") || "0");

    const conditions = [
      gte(processedEmails.emailDate, `${year}-01-01`),
      lte(processedEmails.emailDate, `${year}-12-31`),
    ];

    if (q) {
      const pattern = `%${q}%`;
      conditions.push(
        or(
          like(processedEmails.subject, pattern),
          like(processedEmails.from, pattern),
          like(processedEmails.body, pattern),
          like(processedEmails.snippet, pattern),
          like(processedEmails.extractedMerchant, pattern)
        )!
      );
    }

    if (hasExpense === "true") {
      conditions.push(sql`${processedEmails.hasTransaction} = 1`);
    } else if (hasExpense === "false") {
      conditions.push(sql`${processedEmails.hasTransaction} = 0`);
    }

    const results = await db
      .select({
        id: processedEmails.id,
        messageId: processedEmails.messageId,
        from: processedEmails.from,
        subject: processedEmails.subject,
        snippet: processedEmails.snippet,
        emailDate: processedEmails.emailDate,
        hasTransaction: processedEmails.hasTransaction,
        extractedAmount: processedEmails.extractedAmount,
        extractedMerchant: processedEmails.extractedMerchant,
        transactionId: processedEmails.transactionId,
        invoiceId: processedEmails.invoiceId,
        processedAt: processedEmails.processedAt,
      })
      .from(processedEmails)
      .where(and(...conditions))
      .orderBy(sql`${processedEmails.emailDate} DESC`)
      .limit(limit)
      .offset(offset);

    // Get total count for pagination
    const [countResult] = await db
      .select({ count: sql<number>`count(*)` })
      .from(processedEmails)
      .where(and(...conditions));

    return NextResponse.json({
      emails: results,
      total: countResult?.count || 0,
      limit,
      offset,
    });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Failed to search emails";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
