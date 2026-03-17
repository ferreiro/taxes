import { NextResponse } from "next/server";
import { db } from "@/db";
import { merchants, transactions, invoices } from "@/db/schema";
import { sql } from "drizzle-orm";

const DOMAIN_PREFIXES = ["the", "my", "get", "try", "use", "go", "hey", "with", "www"];

function stripPrefixAndTld(domain: string): string {
  let name = domain.replace(/\.(com|io|co|ai|dev|app|so|us|org|net)$/, "");
  for (const prefix of DOMAIN_PREFIXES) {
    if (name.startsWith(prefix) && name.length > prefix.length) {
      name = name.substring(prefix.length);
      break;
    }
  }
  return name;
}

function levenshtein(a: string, b: string): number {
  const m = a.length,
    n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, (_, i) =>
    Array.from({ length: n + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0))
  );
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      dp[i][j] =
        a[i - 1] === b[j - 1]
          ? dp[i - 1][j - 1]
          : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
    }
  }
  return dp[m][n];
}

export async function GET() {
  try {
    const allMerchants = await db.select().from(merchants);

    // Count transactions per merchant
    const txnCounts = await db
      .select({
        merchantId: transactions.merchantId,
        count: sql<number>`count(*)`.as("count"),
      })
      .from(transactions)
      .where(sql`${transactions.merchantId} IS NOT NULL`)
      .groupBy(transactions.merchantId);
    const txnMap = new Map(txnCounts.map((r) => [r.merchantId, r.count]));

    // Count invoices per merchant
    const invCounts = await db
      .select({
        merchantId: invoices.merchantId,
        count: sql<number>`count(*)`.as("count"),
      })
      .from(invoices)
      .where(sql`${invoices.merchantId} IS NOT NULL`)
      .groupBy(invoices.merchantId);
    const invMap = new Map(invCounts.map((r) => [r.merchantId, r.count]));

    const enriched = allMerchants.map((m) => ({
      ...m,
      normalized: stripPrefixAndTld(m.domain),
      transactionCount: txnMap.get(m.id) || 0,
      invoiceCount: invMap.get(m.id) || 0,
    }));

    // Find duplicate pairs
    const pairs: Array<{ i: number; j: number; confidence: number; reason: string }> = [];

    for (let i = 0; i < enriched.length; i++) {
      for (let j = i + 1; j < enriched.length; j++) {
        const a = enriched[i];
        const b = enriched[j];

        // Exact normalized match (e.g. "thewrightlawfirm" vs "wrightlawfirm" → both "wrightlawfirm")
        if (a.normalized === b.normalized) {
          pairs.push({ i, j, confidence: 0.95, reason: "Same domain after prefix stripping" });
          continue;
        }

        // One contains the other (min 4 chars to avoid false positives)
        if (
          a.normalized.length >= 4 &&
          b.normalized.length >= 4 &&
          (a.normalized.includes(b.normalized) || b.normalized.includes(a.normalized))
        ) {
          pairs.push({ i, j, confidence: 0.7, reason: "One domain contains the other" });
          continue;
        }

        // Levenshtein distance (catches typos)
        if (a.normalized.length >= 4 && b.normalized.length >= 4) {
          const dist = levenshtein(a.normalized, b.normalized);
          const maxLen = Math.max(a.normalized.length, b.normalized.length);
          if (dist <= 2 && dist / maxLen <= 0.3) {
            pairs.push({
              i,
              j,
              confidence: Math.round((1 - dist / maxLen) * 100) / 100,
              reason: `Similar domains (edit distance ${dist})`,
            });
          }
        }
      }
    }

    // Union-find to group into clusters
    const parent = enriched.map((_, idx) => idx);
    const find = (x: number): number => (parent[x] === x ? x : (parent[x] = find(parent[x])));
    const union = (a: number, b: number) => {
      parent[find(a)] = find(b);
    };

    const pairMeta = new Map<string, { confidence: number; reason: string }>();
    for (const pair of pairs) {
      union(pair.i, pair.j);
      const key = `${Math.min(pair.i, pair.j)}-${Math.max(pair.i, pair.j)}`;
      const existing = pairMeta.get(key);
      if (!existing || pair.confidence > existing.confidence) {
        pairMeta.set(key, { confidence: pair.confidence, reason: pair.reason });
      }
    }

    const clusterMap = new Map<number, number[]>();
    for (let i = 0; i < enriched.length; i++) {
      const root = find(i);
      if (!clusterMap.has(root)) clusterMap.set(root, []);
      clusterMap.get(root)!.push(i);
    }

    const clusters = [];
    for (const [, indices] of clusterMap) {
      if (indices.length < 2) continue;
      let maxConf = 0;
      let bestReason = "";
      for (let x = 0; x < indices.length; x++) {
        for (let y = x + 1; y < indices.length; y++) {
          const key = `${Math.min(indices[x], indices[y])}-${Math.max(indices[x], indices[y])}`;
          const meta = pairMeta.get(key);
          if (meta && meta.confidence > maxConf) {
            maxConf = meta.confidence;
            bestReason = meta.reason;
          }
        }
      }
      clusters.push({
        merchants: indices.map((idx) => ({
          id: enriched[idx].id,
          name: enriched[idx].name,
          domain: enriched[idx].domain,
          website: enriched[idx].website,
          transactionCount: enriched[idx].transactionCount,
          invoiceCount: enriched[idx].invoiceCount,
        })),
        confidence: maxConf,
        reason: bestReason,
      });
    }

    clusters.sort((a, b) => b.confidence - a.confidence);

    return NextResponse.json({ duplicates: clusters });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to detect duplicates";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
