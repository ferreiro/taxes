# Accountant App - Implementation Plan

## Stack
- **Framework**: Next.js 14 (App Router)
- **Database**: SQLite via Drizzle ORM + better-sqlite3
- **Bank Connection**: Plaid (Link + Transactions API)
- **Gmail**: Composio SDK
- **AI Categorization**: Groq (Llama) via Vercel AI SDK gateway
- **Styling**: Tailwind CSS + shadcn/ui components
- **Export**: CSV generation + balance sheet PDF

---

## Phase 1: Project Setup & Database
1. Initialize Next.js project with TypeScript, Tailwind, App Router
2. Install dependencies: drizzle-orm, better-sqlite3, plaid, @composio/core, ai (vercel), @ai-sdk/groq, shadcn/ui
3. Set up `.env.local` with all API keys (Plaid, Composio, Groq)
4. Define SQLite schema with Drizzle:
   - `accounts` — connected bank accounts (plaid access tokens, account name)
   - `transactions` — all transactions (amount, date, description, merchant, category_id, source: 'bank' | 'gmail' | 'manual', year)
   - `categories` — expense/income categories (name, type: 'income' | 'expense')
   - `merchant_rules` — domain → category mapping (merchant_domain, category_id, approved: boolean)
5. Seed default categories: Software, Office Supplies, Travel, Meals, Professional Services, Advertising, Rent, Utilities, Payroll, Revenue, Freelance Income, etc.

## Phase 2: Plaid Bank Connection
1. Create Plaid Link integration:
   - `POST /api/plaid/create-link-token` — generates Plaid Link token
   - Client-side Plaid Link component for user to connect Mercury
   - `POST /api/plaid/exchange-token` — exchanges public token for access token, stores in `accounts`
2. Transaction sync:
   - `POST /api/plaid/sync` — pulls transactions for a given year using Plaid Transactions API
   - Stores raw transactions in `transactions` table
   - Extracts merchant domain from transaction merchant name

## Phase 3: Composio Gmail Integration
1. Set up Composio connection:
   - `POST /api/gmail/connect` — initiates Gmail OAuth via Composio (using existing auth config)
   - `POST /api/gmail/scan` — scans inbox for receipts/invoices for a given year
2. Email parsing:
   - Search for emails with keywords: "receipt", "invoice", "payment", "order confirmation"
   - Extract: amount, date, merchant/sender domain, description
   - Store as transactions with source='gmail'

## Phase 4: Smart Categorization (Onboarding Flow)
1. Extract unique merchant domains from all transactions
2. For each unique domain:
   - Fetch the website homepage (lightweight scrape/meta tags)
   - Send domain + website description to Groq (Llama) to assign a category
   - Store as `merchant_rules` with approved=false
3. Present to user in a review UI:
   - List of merchants with AI-suggested categories
   - User can approve, change category, or skip
   - On approve → mark as approved, apply to all matching transactions
4. After onboarding, any new transactions auto-categorize using approved merchant rules
5. Unknown merchants go to "Uncategorized" for review

## Phase 5: Dashboard & Transaction Management
1. **Year Selector** — dropdown to pick fiscal year (default: current year)
2. **Dashboard page** (`/`):
   - Total Income vs Total Expenses summary cards
   - Net profit/loss
   - Breakdown by category (bar chart or simple table)
   - Monthly trend (income vs expenses per month)
3. **Transactions page** (`/transactions`):
   - Filterable table: date, description, amount, category, source
   - Inline category editing (dropdown to change category)
   - Add manual transaction (for cash/personal expenses)
   - Filter by: category, source (bank/gmail/manual), income/expense
4. **Categories page** (`/categories`):
   - Manage merchant rules
   - Add/edit/delete categories

## Phase 6: Export
1. **CSV Export** (`/api/export/csv`):
   - All transactions for selected year
   - Columns: Date, Description, Category, Amount, Type (Income/Expense), Source
2. **Balance Sheet** (`/api/export/balance-sheet`):
   - Summary: Total Income, Total Expenses, Net Profit/Loss
   - Breakdown by category
   - Rendered as a printable page + downloadable PDF
   - Clean format an accountant can use

---

## Implementation Order
1. Phase 1 — Project setup, DB schema, seed categories (~scaffolding)
2. Phase 2 — Plaid integration (connect Mercury, pull transactions)
3. Phase 4 — Smart categorization (this is the core value)
4. Phase 3 — Gmail scanning (can work in parallel but less critical)
5. Phase 5 — Dashboard & transaction UI
6. Phase 6 — Export (CSV + balance sheet)

---

# Phase 7: Cloud Expenses

## Overview
Cloud Expenses section that queries GCP BigQuery billing export to show cost breakdowns by project, service, and time — across multiple billing accounts.

## GCP Setup (User Prerequisites)
Per billing account (you have 2):
1. **Enable BigQuery billing export**: GCP Console → Billing → Billing export → BigQuery → Standard usage cost → pick a dataset
2. **Create a service account** with `roles/bigquery.dataViewer` + `roles/bigquery.jobUser`
3. **Download JSON key** → extract `client_email` + `private_key`
4. **Note the billing table**: `project.dataset.gcp_billing_export_v1_XXXXXX_XXXXXX_XXXXXX` (billing account ID with dashes→underscores)

Data backfills current + previous month automatically. Billing data has ~hours latency, not real-time.

---

## Step 1: Install dependency
```bash
npm install @google-cloud/bigquery
```

## Step 2: Database — `cloudAccounts` table
Add to `src/db/schema.ts`:

```typescript
export const cloudAccounts = sqliteTable("cloud_accounts", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  provider: text("provider").notNull(), // "gcp" | "aws" | "azure"
  name: text("name").notNull(),         // Display name e.g. "Main Billing Account"
  config: text("config").notNull(),     // JSON with provider-specific config
  createdAt: text("created_at").default(sql`CURRENT_TIMESTAMP`),
});
```

GCP config shape:
```json
{
  "projectId": "my-project",
  "clientEmail": "sa@my-project.iam.gserviceaccount.com",
  "privateKey": "-----BEGIN PRIVATE KEY-----...",
  "billingTable": "project.dataset.gcp_billing_export_v1_XXXXXX"
}
```

Extensible — AWS/Azure would have different config shapes in the same column.

## Step 3: BigQuery client — `src/lib/bigquery.ts`
Query functions using `@google-cloud/bigquery`:

- `getCostByProject(config, invoiceMonth)` — net cost per GCP project
- `getCostByService(config, invoiceMonth)` — net cost per service (Compute Engine, Cloud Run, etc.)
- `getDailyCosts(config, invoiceMonth)` — daily cost trend
- `getTopSkus(config, invoiceMonth)` — top 20 SKUs by cost
- `getCostByProjectAndService(config, invoiceMonth)` — drill-down matrix
- `getMonthlyCosts(config)` — monthly trend across all time

All queries compute **net cost** = `SUM(cost) + SUM(credits.amount)` (credits are negative).

BigQuery query costs: first 1 TiB/month free, billing tables are typically small (MBs). Effectively free.

## Step 4: API routes

| Route | Method | Description |
|-------|--------|-------------|
| `/api/cloud-expenses/accounts` | GET | List connected accounts (credentials redacted) |
| `/api/cloud-expenses/accounts` | POST | Add new cloud account (validates with test query) |
| `/api/cloud-expenses/accounts` | DELETE | Remove a cloud account |
| `/api/cloud-expenses/summary` | GET | `?month=202603` — queries ALL connected GCP accounts, merges results, returns `{ byProject, byService, daily, topSkus, totals }` |

## Step 5: Onboarding — "Cloud Providers" section
New card in `/onboarding` page after bank connections:

- **Connect GCP Billing Account** form in a Card:
  - Name (text input)
  - GCP Project ID (text input)
  - Client Email (text input)
  - Private Key (textarea)
  - BigQuery Billing Table (text input — `project.dataset.table_name`)
  - "Test & Connect" button — runs sample query to validate
- List connected cloud accounts below with delete option
- Can add multiple (one per billing account)

## Step 6: Cloud Expenses page — `/cloud-expenses`

**Header:** Month selector (arrows + dropdown) + connected account count

**Summary Cards (grid of 4):**
1. Total Cloud Spend (net cost this month)
2. Number of Active Projects
3. Top Service (highest cost service name + amount)
4. Month-over-Month Change (% delta vs previous month)

**Main Content (tabs):**

| Tab | Content |
|-----|---------|
| **By Project** | Table: project name, net cost, % of total. Sorted by cost desc. |
| **By Service** | Table: service name (Compute Engine, etc.), net cost, % of total. |
| **Daily Trend** | Bar chart showing daily spend for selected month. |
| **Top SKUs** | Table: service, SKU description, cost, usage amount + unit. Top 20. |

## Step 7: Navigation
Add "Cloud" link in `layout.tsx` between "Categories" and "Balance Sheet".

---

## Files to Create/Modify

| File | Action |
|------|--------|
| `package.json` | Modify — add `@google-cloud/bigquery` |
| `src/db/schema.ts` | Modify — add `cloudAccounts` table |
| `src/lib/bigquery.ts` | **Create** — BigQuery client + queries |
| `src/app/api/cloud-expenses/accounts/route.ts` | **Create** — account CRUD |
| `src/app/api/cloud-expenses/summary/route.ts` | **Create** — billing data endpoint |
| `src/app/cloud-expenses/page.tsx` | **Create** — cloud expenses dashboard |
| `src/app/onboarding/page.tsx` | Modify — add GCP connection section |
| `src/app/layout.tsx` | Modify — add nav link |

## Not in Scope (Future)
- AWS Cost Explorer / Azure Cost Management
- Budget alerts / thresholds
- SQLite caching layer for BigQuery results
- Per-label cost breakdown
- Cost anomaly detection

---

# Phase 8: Invoice-Transaction Auto-Matching

## Overview
For each unlinked invoice, query the DB for candidate transactions within ±45 days with similar amounts, then pass the candidates to AI to pick the best match. User approves/rejects each suggestion before it's linked.

## Implementation

### 1. AI matching function in `src/lib/groq.ts`
Add `matchInvoiceToTransaction()` — takes an invoice (vendor, amount, date) and an array of candidate transactions, returns the best match ID + confidence score (or null if no match).

Uses `generateObject()` with a Zod schema:
```ts
z.object({
  matchedTransactionId: z.number().nullable(),
  confidence: z.number().min(0).max(1),
  reasoning: z.string(),
})
```

### 2. New DB table: `invoiceMatches` in `src/db/schema.ts`
Stores pending match suggestions before user approves:
```
id, invoiceId, transactionId, confidence, reasoning, status (pending|approved|rejected), createdAt
```

### 3. API route: `POST /api/invoices/match`
Generates match suggestions:
1. Find all invoices where `transactionId IS NULL` and no pending match exists
2. For each, query transactions within ±45 days with amount within 10%
3. If candidates found, call AI to pick the best match
4. Insert suggestion into `invoice_matches` table
5. Return count of new suggestions

### 4. API route: `GET /api/invoices/match`
Returns pending matches for the review UI:
- Joins `invoice_matches` with `invoices` and `transactions`
- Filters by `status = 'pending'`
- Returns invoice details + transaction details + confidence + reasoning

### 5. API route: `POST /api/invoices/match/approve`
Accepts `{ matchId, action: "approve" | "reject" }`:
- If approved: set `invoice.transactionId`, set `invoice.status = 'paid'`, mark match as approved
- If rejected: mark match as rejected (won't be suggested again)

### 6. Pending matches banner on Invoices page
- Fetch pending match count on page load
- If > 0, show banner: "X invoices have potential transaction matches — Review"
- "Review" opens match review UI
- "Find Matches" button near filters to trigger `POST /api/invoices/match`

### 7. Nav indicator in `src/app/layout.tsx`
- Client component `PendingMatchesBadge` next to "Invoices" nav link
- Fetches pending match count, shows badge if > 0

### 8. Match review UI (`src/components/match-review.tsx`)
- Each pending match as a card:
  - Left: invoice info (vendor, amount, date)
  - Right: matched transaction (description, amount, date, merchant)
  - AI confidence + reasoning
  - Approve / Reject buttons
- After review, refresh invoices list

### Files to Create/Modify
| File | Action |
|------|--------|
| `src/db/schema.ts` | Modify — add `invoiceMatches` table |
| `src/lib/groq.ts` | Modify — add `matchInvoiceToTransaction()` |
| `src/app/api/invoices/match/route.ts` | **Create** — GET + POST |
| `src/app/api/invoices/match/approve/route.ts` | **Create** — POST |
| `src/components/match-review.tsx` | **Create** — review UI |
| `src/components/pending-matches-badge.tsx` | **Create** — nav badge |
| `src/app/invoices/page.tsx` | Modify — add banner + review trigger |
| `src/app/layout.tsx` | Modify — add badge to Invoices nav link |
| DB migration via `sqlite3` CLI for new table |
