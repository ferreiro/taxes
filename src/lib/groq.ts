import { generateObject, gateway } from "ai";
import { z } from "zod";

// Using Vercel AI Gateway — swap models by changing this string
// Haiku: fast, cheap, supports structured outputs (json_schema)
const MODEL = process.env.AI_MODEL || "anthropic/claude-haiku-4-5-20251001";

export async function categorizeWithAI(
  merchants: Array<{ domain: string; websiteDescription?: string }>,
  categoryNames: string[]
): Promise<
  Array<{ domain: string; suggestedCategory: string; confidence: number }>
> {
  const { object } = await generateObject({
    model: gateway(MODEL),
    schema: z.object({
      results: z.array(
        z.object({
          domain: z.string(),
          suggestedCategory: z.string(),
          confidence: z.number().min(0).max(1),
        })
      ),
    }),
    prompt: `You are a business expense categorizer for a tech startup. Assign each merchant to the most appropriate category.

Available categories: ${categoryNames.join(", ")}

Merchants to categorize:
${merchants
  .map(
    (m) =>
      `- ${m.domain}${m.websiteDescription ? `: ${m.websiteDescription}` : ""}`
  )
  .join("\n")}

Rules:
- Use your general knowledge of well-known companies (e.g. amazon.com = marketplace, youtube.com = advertising/marketing, apple.com = hardware, rinse.com = laundry service).
- Do NOT default to "Uncategorized" just because the website description is missing. If you recognize the domain, categorize it based on what you know.
- Only use "Uncategorized" if the domain is truly obscure and unrecognizable.
- For ambiguous merchants (e.g. Amazon could be office supplies or software), pick the most common business expense category.`,
  });

  return object.results;
}

export async function matchInvoiceToTransaction(
  invoice: { vendor: string; amount: number; issueDate: string; invoiceNumber?: string | null },
  candidates: Array<{ id: number; date: string; description: string; amount: number; merchantName?: string | null; merchantDomain?: string | null }>
): Promise<{
  matchedTransactionId: number | null;
  confidence: number;
  reasoning: string;
}> {
  const { object } = await generateObject({
    model: gateway(MODEL),
    schema: z.object({
      matchedTransactionId: z.number().nullable(),
      confidence: z.number().min(0).max(1),
      reasoning: z.string(),
    }),
    prompt: `You are matching an invoice to its corresponding bank transaction. Pick the BEST match from the candidates, or return null if none match.

INVOICE:
- Vendor: ${invoice.vendor}
- Amount: $${invoice.amount.toFixed(2)}
- Date: ${invoice.issueDate}
${invoice.invoiceNumber ? `- Invoice #: ${invoice.invoiceNumber}` : ""}

CANDIDATE TRANSACTIONS:
${candidates.map((t) => `- ID ${t.id}: ${t.description} | $${Math.abs(t.amount).toFixed(2)} | ${t.date}${t.merchantName ? ` | merchant: ${t.merchantName}` : ""}${t.merchantDomain ? ` (${t.merchantDomain})` : ""}`).join("\n")}

Rules:
- Amount should match closely (within ~10%)
- Vendor name and transaction description/merchant should refer to the same company
- Dates should be reasonably close (invoice date is usually before or near the transaction date)
- If no candidate is a good match, set matchedTransactionId to null
- Return confidence 0-1 (>0.8 = strong match, 0.5-0.8 = possible, <0.5 = unlikely)`,
  });

  return object;
}

export async function resolveMerchantsFromEmails(
  merchantsWithEmails: Array<{
    domain: string;
    transactionDescription: string;
    transactionAmount: number;
    emails: Array<{
      subject: string;
      from: string;
      body: string;
    }>;
  }>,
  categoryNames: string[]
): Promise<
  Array<{
    domain: string;
    realMerchantName: string | null;
    realMerchantDomain: string | null;
    suggestedCategory: string;
    confidence: number;
  }>
> {
  const { object } = await generateObject({
    model: gateway(MODEL),
    schema: z.object({
      results: z.array(
        z.object({
          domain: z.string(),
          realMerchantName: z.string().nullable(),
          realMerchantDomain: z.string().nullable(),
          suggestedCategory: z.string(),
          confidence: z.number().min(0).max(1),
        })
      ),
    }),
    prompt: `You are resolving ambiguous bank transaction merchants using receipt/payment emails found in the user's Gmail.

For each merchant below, the bank name was unclear but we found potentially related emails. Your job:
1. Determine if any email is a receipt/payment for this transaction (match by amount, timing, merchant name)
2. If yes, extract the REAL merchant/vendor name and their domain from the email body
3. Assign the appropriate expense category

Available categories: ${categoryNames.join(", ")}

Merchants to resolve:
${merchantsWithEmails
  .map(
    (m) => `
--- "${m.domain}" (bank: "${m.transactionDescription}", $${m.transactionAmount.toFixed(2)}) ---
${m.emails
  .slice(0, 3)
  .map(
    (e, i) => `  Email ${i + 1}:
    From: ${e.from}
    Subject: ${e.subject}
    Body: ${e.body.slice(0, 1500)}`
  )
  .join("\n")}
`
  )
  .join("\n")}

Rules:
- Extract the real product/service name, NOT the payment processor (e.g., "CSVBox" not "Paddle", the recipient person not "PayPal")
- For Paddle/Stripe/PayPal/LemonSqueezy, look in the email body for the actual vendor
- realMerchantDomain should be the product's domain (e.g., "csvbox.io"), not the processor's
- If it's a personal payment (PayPal to a person, Venmo, etc.), set realMerchantName to the person's name and category to "Personal Expenses"
- If no email matches, set realMerchantName and realMerchantDomain to null
- Always provide a suggestedCategory`,
  });

  return object.results;
}

export async function extractExpenseFromEmail(emailContent: string): Promise<{
  amount: number | null;
  merchant: string | null;
  date: string | null;
  description: string;
  isBusinessExpense: boolean;
}> {
  const { object } = await generateObject({
    model: gateway(MODEL),
    schema: z.object({
      amount: z.number().nullable(),
      merchant: z.string().nullable(),
      date: z.string().nullable(),
      description: z.string(),
      isBusinessExpense: z.boolean(),
    }),
    prompt: `Extract expense/receipt information from this email. If it's not a receipt, invoice, or payment confirmation, set isBusinessExpense to false.

Email content:
${emailContent.slice(0, 3000)}

Extract: amount (in USD), merchant name, date (YYYY-MM-DD), brief description, and whether it looks like a business expense.`,
  });

  return object;
}
