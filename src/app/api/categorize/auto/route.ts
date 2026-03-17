import { NextResponse } from "next/server";
import { db } from "@/db";
import { transactions, categories, merchantRules } from "@/db/schema";
import { eq, isNull, sql, and } from "drizzle-orm";
import { categorizeWithAI, resolveMerchantsFromEmails } from "@/lib/groq";
import { getGmailConnection, fetchEmails } from "@/lib/gmail";

function buildGmailQueries(
  domain: string,
  description: string,
  amount?: number
): string[] {
  const name = domain.replace(/\.(com|io|co|ai|dev|app|so|us|org|net)$/, "");
  const queries: string[] = [];

  // Search for merchant name in receipts/payment emails
  queries.push(
    `${name} (receipt OR invoice OR payment OR order OR subscription)`
  );

  // If description differs from domain, also search by description
  const desc = description.toLowerCase().replace(/[^a-z0-9\s]/g, "").trim();
  if (desc && desc !== name) {
    queries.push(`${desc} (receipt OR payment OR invoice)`);
  }

  // Amount-specific search
  if (amount) {
    queries.push(`${name} $${amount.toFixed(2)}`);
  }

  return queries;
}

export async function POST() {
  try {
    // Step 1: Get all unique uncategorized merchant domains
    const uncategorized = await db
      .selectDistinct({ merchantDomain: transactions.merchantDomain })
      .from(transactions)
      .where(isNull(transactions.categoryId))
      .then((rows) =>
        rows
          .filter((r) => r.merchantDomain)
          .map((r) => r.merchantDomain as string)
      );

    if (uncategorized.length === 0) {
      return NextResponse.json({ message: "No uncategorized merchants found" });
    }

    // Step 2: Check which ones already have rules
    const existingRules = await db.select().from(merchantRules);
    const rulesMap = new Map(existingRules.map((r) => [r.merchantDomain, r]));

    // Include unapproved rules so the AI can re-categorize them with better data
    const newDomains = uncategorized.filter((d) => !rulesMap.has(d));
    const unapprovedDomains = uncategorized.filter((d) => {
      const rule = rulesMap.get(d);
      return rule && !rule.approved;
    });
    const domainsToProcess = [...newDomains, ...unapprovedDomains];

    // Step 3: For new/unapproved domains, try to fetch website info and categorize with AI
    const allCategories = await db.select().from(categories);
    const categoryNames = allCategories.map((c) => c.name);
    const categoryMap = new Map(allCategories.map((c) => [c.name, c.id]));

    let gmailResolved = 0;

    if (domainsToProcess.length > 0) {
      // Step 3a: Fetch website descriptions
      const merchants = await Promise.all(
        domainsToProcess.slice(0, 50).map(async (domain) => {
          let websiteDescription: string | undefined;
          try {
            const res = await fetch(`https://${domain}`, {
              signal: AbortSignal.timeout(5000),
            });
            const html = await res.text();
            const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
            const descMatch = html.match(
              /<meta[^>]*name=["']description["'][^>]*content=["']([^"']+)["']/i
            );
            websiteDescription =
              descMatch?.[1] || titleMatch?.[1] || undefined;
          } catch {
            // Website not reachable, that's okay
          }
          return { domain, websiteDescription };
        })
      );

      // Step 3b: Gmail-enhanced resolution for merchants without website descriptions
      const unresolvedMerchants = merchants.filter(
        (m) => !m.websiteDescription
      );

      const gmailResolutions = new Map<
        string,
        {
          realMerchantName: string | null;
          realMerchantDomain: string | null;
          suggestedCategory: string;
        }
      >();

      if (unresolvedMerchants.length > 0) {
        const gmailConnection = await getGmailConnection();

        if (gmailConnection) {
          console.log(
            `[Auto-categorize] Gmail lookup for ${unresolvedMerchants.length} unresolved merchants`
          );

          // For each unresolved merchant, get a sample transaction for context
          const merchantTxnInfo = await Promise.all(
            unresolvedMerchants.map(async (m) => {
              const [txn] = await db
                .select({
                  description: transactions.description,
                  amount: transactions.amount,
                })
                .from(transactions)
                .where(eq(transactions.merchantDomain, m.domain))
                .limit(1);
              return { ...m, txn };
            })
          );

          // Search Gmail in batches of 5
          const GMAIL_BATCH = 5;
          const merchantsWithEmails: Array<{
            domain: string;
            transactionDescription: string;
            transactionAmount: number;
            emails: Array<{ subject: string; from: string; body: string }>;
          }> = [];

          for (let i = 0; i < merchantTxnInfo.length; i += GMAIL_BATCH) {
            const batch = merchantTxnInfo.slice(i, i + GMAIL_BATCH);

            const results = await Promise.all(
              batch.map(async (m) => {
                if (!m.txn) return null;

                const queries = buildGmailQueries(
                  m.domain,
                  m.txn.description,
                  m.txn.amount
                );

                // Try each query until we find results
                for (const query of queries) {
                  try {
                    const result = await fetchEmails(
                      gmailConnection.connectedAccountId,
                      query,
                      3
                    );
                    if (result.messages.length > 0) {
                      return {
                        domain: m.domain,
                        transactionDescription: m.txn.description,
                        transactionAmount: m.txn.amount,
                        emails: result.messages.map((msg) => ({
                          subject: msg.subject,
                          from: msg.from,
                          body: msg.body || msg.snippet,
                        })),
                      };
                    }
                  } catch {
                    // Gmail search failed, try next query
                  }
                }
                return null;
              })
            );

            for (const r of results) {
              if (r) merchantsWithEmails.push(r);
            }
          }

          // Step 3c: AI resolution from email context
          if (merchantsWithEmails.length > 0) {
            console.log(
              `[Auto-categorize] Resolving ${merchantsWithEmails.length} merchants from Gmail emails`
            );

            const resolved = await resolveMerchantsFromEmails(
              merchantsWithEmails,
              categoryNames
            );

            for (const r of resolved) {
              if (
                r.realMerchantName ||
                r.suggestedCategory !== "Uncategorized"
              ) {
                gmailResolutions.set(r.domain, {
                  realMerchantName: r.realMerchantName,
                  realMerchantDomain: r.realMerchantDomain,
                  suggestedCategory: r.suggestedCategory,
                });
              }
            }

            gmailResolved = gmailResolutions.size;
            console.log(
              `[Auto-categorize] Gmail resolved ${gmailResolved} merchants`
            );
          }
        }
      }

      // Step 3d: Enrich merchants with Gmail data, then AI categorize
      const enrichedMerchants = merchants.map((m) => {
        const gmail = gmailResolutions.get(m.domain);
        if (gmail && !m.websiteDescription) {
          return {
            ...m,
            websiteDescription: `[Gmail resolved] Real merchant: ${gmail.realMerchantName || "unknown"}${gmail.realMerchantDomain ? ` (${gmail.realMerchantDomain})` : ""}`,
          };
        }
        return m;
      });

      const aiResults = await categorizeWithAI(enrichedMerchants, categoryNames);

      // Store merchant rules
      for (const result of aiResults) {
        // Prefer Gmail-resolved category if available
        const gmail = gmailResolutions.get(result.domain);
        const finalCategory =
          gmail?.suggestedCategory || result.suggestedCategory;
        const catId =
          categoryMap.get(finalCategory) ||
          categoryMap.get(result.suggestedCategory);

        if (catId) {
          const websiteDesc =
            enrichedMerchants.find((m) => m.domain === result.domain)
              ?.websiteDescription || null;

          // Use Gmail-resolved name if available
          const merchantName =
            gmail?.realMerchantName || result.domain;

          const existingRule = rulesMap.get(result.domain);
          if (existingRule && !existingRule.approved) {
            await db
              .update(merchantRules)
              .set({
                categoryId: catId,
                merchantName,
                websiteDescription:
                  websiteDesc || existingRule.websiteDescription,
              })
              .where(eq(merchantRules.id, existingRule.id));
          } else if (!existingRule) {
            await db
              .insert(merchantRules)
              .values({
                merchantDomain: result.domain,
                merchantName,
                categoryId: catId,
                approved: false,
                websiteDescription: websiteDesc,
              })
              .onConflictDoNothing({ target: merchantRules.merchantDomain });
          }
        }
      }
    }

    // Step 4: Apply approved rules to transactions
    const approvedRules = await db
      .select()
      .from(merchantRules)
      .where(eq(merchantRules.approved, true));

    let applied = 0;
    for (const rule of approvedRules) {
      if (!rule.categoryId) continue;
      const result = await db
        .update(transactions)
        .set({ categoryId: rule.categoryId })
        .where(
          sql`${transactions.merchantDomain} = ${rule.merchantDomain} AND ${transactions.categoryId} IS NULL`
        );
      if (result.changes) applied += result.changes;
    }

    return NextResponse.json({
      newMerchants: newDomains.length,
      recategorized: unapprovedDomains.length,
      rulesApplied: applied,
      pendingReview: domainsToProcess.length,
      gmailResolved,
    });
  } catch (error: unknown) {
    console.error("Error auto-categorizing:", error);
    const message =
      error instanceof Error ? error.message : "Failed to auto-categorize";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
