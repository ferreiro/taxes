import { NextRequest, NextResponse } from "next/server";
import { plaidClient } from "@/lib/plaid";
import { db } from "@/db";
import { plaidAccounts, transactions } from "@/db/schema";
import { eq } from "drizzle-orm";

function extractDomain(merchant: string | null | undefined): string | null {
  if (!merchant) return null;
  const cleaned = merchant
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, "")
    .trim()
    .split(/\s+/)[0];
  return cleaned || null;
}

export async function POST(req: NextRequest) {
  try {
    const { accountId, year } = await req.json();

    if (!accountId || !year) {
      return NextResponse.json(
        { error: "accountId and year are required" },
        { status: 400 }
      );
    }

    const [account] = await db
      .select()
      .from(plaidAccounts)
      .where(eq(plaidAccounts.id, accountId));

    if (!account) {
      return NextResponse.json(
        { error: "Account not found" },
        { status: 404 }
      );
    }

    const startDate = `${year}-01-01`;
    const endDate = `${year}-12-31`;

    let allTransactions: Array<{
      transaction_id: string;
      date: string;
      name: string;
      amount: number;
      merchant_name?: string | null;
    }> = [];
    let hasMore = true;
    let offset = 0;

    while (hasMore) {
      const response = await plaidClient.transactionsGet({
        access_token: account.plaidAccessToken,
        start_date: startDate,
        end_date: endDate,
        options: { count: 500, offset },
      });

      allTransactions = allTransactions.concat(response.data.transactions);
      hasMore = allTransactions.length < response.data.total_transactions;
      offset = allTransactions.length;
    }

    let inserted = 0;
    for (const txn of allTransactions) {
      // Plaid: positive = money spent (expense), negative = money received (income)
      const isIncome = txn.amount < 0;
      const amount = Math.abs(txn.amount);

      await db
        .insert(transactions)
        .values({
          date: txn.date,
          description: txn.name,
          amount,
          type: isIncome ? "income" : "expense",
          source: "bank",
          merchantDomain: extractDomain(txn.merchant_name || txn.name),
          externalId: `plaid_${txn.transaction_id}`,
          rawData: JSON.stringify(txn),
        })
        .onConflictDoNothing({ target: transactions.externalId });

      inserted++;
    }

    return NextResponse.json({
      total: allTransactions.length,
      inserted,
      year,
    });
  } catch (error: unknown) {
    console.error("Error syncing Plaid transactions:", error);
    const message =
      error instanceof Error ? error.message : "Failed to sync transactions";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
