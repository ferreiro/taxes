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

## File Structure
```
/app
  /page.tsx                    — Dashboard (year selector, summary)
  /transactions/page.tsx       — Transaction list & management
  /categories/page.tsx         — Category & merchant rule management
  /onboarding/page.tsx         — Connect bank, Gmail, review categories
  /balance-sheet/page.tsx      — Printable balance sheet
  /api
    /plaid
      /create-link-token/route.ts
      /exchange-token/route.ts
      /sync/route.ts
    /gmail
      /connect/route.ts
      /scan/route.ts
    /categorize
      /auto/route.ts           — Run AI categorization on uncategorized
      /rules/route.ts          — CRUD merchant rules
    /export
      /csv/route.ts
      /balance-sheet/route.ts
    /transactions
      /route.ts                — CRUD transactions
/db
  /schema.ts                   — Drizzle schema
  /index.ts                    — DB connection
  /seed.ts                     — Default categories
/components
  /plaid-link.tsx              — Plaid Link button
  /year-selector.tsx
  /transaction-table.tsx
  /category-badge.tsx
  /summary-cards.tsx
  /merchant-review.tsx         — Onboarding merchant review UI
/lib
  /plaid.ts                    — Plaid client
  /composio.ts                 — Composio client
  /groq.ts                     — Groq/AI categorization
  /utils.ts
```

## Environment Variables (.env.local)
```
PLAID_CLIENT_ID=
PLAID_SECRET=
PLAID_ENV=sandbox  # switch to production later

COMPOSIO_API_KEY=ak_gh1D2lVfx133ffUMZcYr
COMPOSIO_PROJECT_ID=pr_Ru-80mRjjByH
COMPOSIO_AUTH_CONFIG_ID=ac_EYJZ6Fu-Dd8-

GROQ_API_KEY=
```

---

## Implementation Order
1. Phase 1 — Project setup, DB schema, seed categories (~scaffolding)
2. Phase 2 — Plaid integration (connect Mercury, pull transactions)
3. Phase 4 — Smart categorization (this is the core value)
4. Phase 3 — Gmail scanning (can work in parallel but less critical)
5. Phase 5 — Dashboard & transaction UI
6. Phase 6 — Export (CSV + balance sheet)
