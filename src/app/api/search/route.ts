import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { transactions, invoices, categories, merchants, merchantRules } from "@/db/schema";
import { and, sql, ne } from "drizzle-orm";

export async function GET(req: NextRequest) {
  try {
    const q = new URL(req.url).searchParams.get("q")?.trim();
    if (!q) {
      return NextResponse.json({ transactions: [], invoices: [], merchants: [] });
    }

    const pattern = `%${q}%`;

    const txnResults = await db
      .select({
        id: transactions.id,
        date: transactions.date,
        description: transactions.description,
        amount: transactions.amount,
        type: transactions.type,
        categoryName: categories.name,
        merchantName: merchants.name,
      })
      .from(transactions)
      .leftJoin(categories, sql`${transactions.categoryId} = ${categories.id}`)
      .leftJoin(merchants, sql`${transactions.merchantId} = ${merchants.id}`)
      .where(
        and(
          ne(transactions.status, "failed"),
          sql`(${transactions.description} LIKE ${pattern} OR ${merchants.name} LIKE ${pattern} OR ${categories.name} LIKE ${pattern})`
        )
      )
      .orderBy(sql`${transactions.date} DESC`)
      .limit(8);

    const invResults = await db
      .select({
        id: invoices.id,
        vendor: invoices.vendor,
        invoiceNumber: invoices.invoiceNumber,
        amount: invoices.amount,
        issueDate: invoices.issueDate,
        status: invoices.status,
        merchantName: merchants.name,
      })
      .from(invoices)
      .leftJoin(merchants, sql`${invoices.merchantId} = ${merchants.id}`)
      .where(
        sql`(${invoices.vendor} LIKE ${pattern} OR ${invoices.invoiceNumber} LIKE ${pattern} OR ${invoices.emailSubject} LIKE ${pattern} OR ${merchants.name} LIKE ${pattern})`
      )
      .orderBy(sql`${invoices.issueDate} DESC`)
      .limit(8);

    const merchantResults = await db
      .select({
        domain: merchantRules.merchantDomain,
        name: merchantRules.merchantName,
        categoryName: categories.name,
        categoryColor: categories.color,
        approved: merchantRules.approved,
      })
      .from(merchantRules)
      .leftJoin(categories, sql`${merchantRules.categoryId} = ${categories.id}`)
      .where(
        sql`(${merchantRules.merchantDomain} LIKE ${pattern} OR ${merchantRules.merchantName} LIKE ${pattern})`
      )
      .orderBy(sql`${merchantRules.approved} DESC, ${merchantRules.merchantDomain} ASC`)
      .limit(8);

    return NextResponse.json({
      transactions: txnResults,
      invoices: invResults,
      merchants: merchantResults,
    });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Search failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
