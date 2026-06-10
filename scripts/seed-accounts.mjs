// Idempotent seed of the default chart of accounts.
// Run once after creating the ledger tables:  node scripts/seed-accounts.mjs
import Database from "better-sqlite3";
import path from "node:path";

const db = new Database(path.join(process.cwd(), "accountant.db"));
const now = new Date().toISOString();

const ACCOUNTS = [
  ["1000", "Cash", "asset", "current_asset", 0, "debit"],
  ["1100", "Accounts Receivable", "asset", "current_asset", 0, "debit"],
  ["1500", "Fixed Assets / Equipment", "asset", "fixed_asset", 0, "debit"],
  ["1510", "Accumulated Depreciation", "asset", "fixed_asset", 1, "credit"],
  ["2000", "Accounts Payable", "liability", "current_liability", 0, "credit"],
  ["2100", "Credit Card", "liability", "current_liability", 0, "credit"],
  ["2200", "Loans Payable", "liability", "long_term_liability", 0, "credit"],
  ["3000", "Owner's Equity / Contributions", "equity", null, 0, "credit"],
  ["3900", "Retained Earnings", "equity", null, 0, "credit"],
  ["4000", "Sales Revenue", "revenue", null, 0, "credit"],
  ["6000", "General Expense", "expense", null, 0, "debit"],
  ["6500", "Depreciation Expense", "expense", null, 0, "debit"],
];

const stmt = db.prepare(
  `INSERT OR IGNORE INTO chart_of_accounts
     (code, name, type, subtype, is_contra, normal_balance, created_at)
   VALUES (?, ?, ?, ?, ?, ?, ?)`
);

let inserted = 0;
for (const a of ACCOUNTS) {
  const res = stmt.run(...a, now);
  inserted += res.changes;
}
console.log(`Seed complete. ${inserted} new account(s) added.`);
