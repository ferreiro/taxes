import { sqliteTable, text, integer, real } from "drizzle-orm/sqlite-core";

export const accounts = sqliteTable("accounts", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  mercuryAccountId: text("mercury_account_id").notNull().unique(),
  name: text("name").notNull(),
  type: text("type"),
  createdAt: text("created_at")
    .notNull()
    .$defaultFn(() => new Date().toISOString()),
});

export const plaidAccounts = sqliteTable("plaid_accounts", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  plaidAccessToken: text("plaid_access_token").notNull(),
  plaidItemId: text("plaid_item_id").notNull(),
  plaidAccountId: text("plaid_account_id"),
  institutionName: text("institution_name"),
  createdAt: text("created_at")
    .notNull()
    .$defaultFn(() => new Date().toISOString()),
});

export const categories = sqliteTable("categories", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull().unique(),
  type: text("type", { enum: ["income", "expense"] }).notNull(),
  color: text("color").notNull().default("#6b7280"),
});

export const merchants = sqliteTable("merchants", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  domain: text("domain").notNull().unique(),
  website: text("website"),
  logoUrl: text("logo_url"),
  notes: text("notes"),
  createdAt: text("created_at")
    .notNull()
    .$defaultFn(() => new Date().toISOString()),
});

export const merchantRules = sqliteTable("merchant_rules", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  merchantDomain: text("merchant_domain").notNull().unique(),
  merchantName: text("merchant_name"),
  categoryId: integer("category_id").references(() => categories.id),
  approved: integer("approved", { mode: "boolean" }).notNull().default(false),
  websiteDescription: text("website_description"),
  createdAt: text("created_at")
    .notNull()
    .$defaultFn(() => new Date().toISOString()),
});

export const transactions = sqliteTable("transactions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  date: text("date").notNull(),
  description: text("description").notNull(),
  amount: real("amount").notNull(),
  type: text("type", { enum: ["income", "expense"] }).notNull(),
  categoryId: integer("category_id").references(() => categories.id),
  source: text("source", { enum: ["bank", "gmail", "manual", "gcp"] })
    .notNull()
    .default("bank"),
  merchantId: integer("merchant_id").references(() => merchants.id),
  merchantDomain: text("merchant_domain"),
  accountId: integer("account_id").references(() => accounts.id),
  status: text("status", { enum: ["completed", "failed", "pending"] })
    .notNull()
    .default("completed"),
  notes: text("notes"),
  kind: text("kind"),
  externalId: text("external_id").unique(),
  rawData: text("raw_data"),
  createdAt: text("created_at")
    .notNull()
    .$defaultFn(() => new Date().toISOString()),
});

export const processedEmails = sqliteTable("processed_emails", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  messageId: text("message_id").notNull().unique(),
  threadId: text("thread_id"),
  from: text("from"),
  subject: text("subject"),
  snippet: text("snippet"),
  body: text("body"),
  emailDate: text("email_date"),
  hasTransaction: integer("has_transaction", { mode: "boolean" })
    .notNull()
    .default(false),
  extractedAmount: real("extracted_amount"),
  extractedMerchant: text("extracted_merchant"),
  transactionId: integer("transaction_id").references(() => transactions.id),
  invoiceId: integer("invoice_id").references(() => invoices.id),
  processedAt: text("processed_at")
    .notNull()
    .$defaultFn(() => new Date().toISOString()),
});

export const emailScanStatus = sqliteTable("email_scan_status", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  status: text("status", {
    enum: ["idle", "running", "completed", "error"],
  })
    .notNull()
    .default("idle"),
  totalProcessed: integer("total_processed").notNull().default(0),
  totalFound: integer("total_found").notNull().default(0),
  totalSkipped: integer("total_skipped").notNull().default(0),
  year: text("year"),
  currentQueryIndex: integer("current_query_index").notNull().default(0),
  currentPageToken: text("current_page_token"),
  pendingMessageIds: text("pending_message_ids"), // JSON array of message IDs to process
  lastMessageDate: text("last_message_date"),
  lastError: text("last_error"),
  startedAt: text("started_at"),
  completedAt: text("completed_at"),
  updatedAt: text("updated_at")
    .notNull()
    .$defaultFn(() => new Date().toISOString()),
});

export const invoices = sqliteTable("invoices", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  source: text("source", { enum: ["email_sync", "manual"] })
    .notNull()
    .default("manual"),
  vendor: text("vendor").notNull(),
  invoiceNumber: text("invoice_number"),
  amount: real("amount").notNull(),
  issueDate: text("issue_date").notNull(),
  dueDate: text("due_date"),
  status: text("status", { enum: ["pending", "paid", "overdue"] })
    .notNull()
    .default("pending"),
  merchantId: integer("merchant_id").references(() => merchants.id),
  transactionId: integer("transaction_id").references(() => transactions.id),
  emailMessageId: text("email_message_id"),
  emailFrom: text("email_from"),
  emailSubject: text("email_subject"),
  emailBody: text("email_body"),
  createdAt: text("created_at")
    .notNull()
    .$defaultFn(() => new Date().toISOString()),
});

export const attachments = sqliteTable("attachments", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  transactionId: integer("transaction_id").references(() => transactions.id),
  invoiceId: integer("invoice_id").references(() => invoices.id),
  filename: text("filename").notNull(),
  mimeType: text("mime_type").notNull(),
  filePath: text("file_path").notNull(),
  size: integer("size"),
  emailMessageId: text("email_message_id"),
  createdAt: text("created_at")
    .notNull()
    .$defaultFn(() => new Date().toISOString()),
});

export const invoiceMatches = sqliteTable("invoice_matches", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  invoiceId: integer("invoice_id")
    .notNull()
    .references(() => invoices.id),
  transactionId: integer("transaction_id")
    .notNull()
    .references(() => transactions.id),
  confidence: real("confidence").notNull(),
  reasoning: text("reasoning").notNull(),
  status: text("status", { enum: ["pending", "approved", "rejected"] })
    .notNull()
    .default("pending"),
  createdAt: text("created_at")
    .notNull()
    .$defaultFn(() => new Date().toISOString()),
});

export const scanLogs = sqliteTable("scan_logs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  level: text("level", { enum: ["info", "warn", "error"] })
    .notNull()
    .default("info"),
  message: text("message").notNull(),
  createdAt: text("created_at")
    .notNull()
    .$defaultFn(() => new Date().toISOString()),
});

// Type exports
export type Account = typeof accounts.$inferSelect;
export type NewAccount = typeof accounts.$inferInsert;
export type PlaidAccount = typeof plaidAccounts.$inferSelect;
export type NewPlaidAccount = typeof plaidAccounts.$inferInsert;
export type Category = typeof categories.$inferSelect;
export type NewCategory = typeof categories.$inferInsert;
export type Merchant = typeof merchants.$inferSelect;
export type NewMerchant = typeof merchants.$inferInsert;
export type MerchantRule = typeof merchantRules.$inferSelect;
export type NewMerchantRule = typeof merchantRules.$inferInsert;
export type Transaction = typeof transactions.$inferSelect;
export type NewTransaction = typeof transactions.$inferInsert;
export type Invoice = typeof invoices.$inferSelect;
export type NewInvoice = typeof invoices.$inferInsert;
export type InvoiceMatch = typeof invoiceMatches.$inferSelect;
export type NewInvoiceMatch = typeof invoiceMatches.$inferInsert;
