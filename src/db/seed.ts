import { db } from "./index";
import { categories } from "./schema";

const defaultCategories = [
  // Income
  { name: "Revenue", type: "income" as const, color: "#22c55e" },
  { name: "Freelance Income", type: "income" as const, color: "#16a34a" },
  { name: "Personal Loan / Owner Transfer", type: "income" as const, color: "#0891b2" },
  { name: "Refunds", type: "income" as const, color: "#4ade80" },
  { name: "Other Income", type: "income" as const, color: "#86efac" },

  // Expenses
  { name: "Software & SaaS", type: "expense" as const, color: "#3b82f6" },
  { name: "Office Supplies", type: "expense" as const, color: "#f59e0b" },
  { name: "Travel", type: "expense" as const, color: "#ef4444" },
  { name: "Meals & Entertainment", type: "expense" as const, color: "#f97316" },
  { name: "Professional Services", type: "expense" as const, color: "#8b5cf6" },
  { name: "Advertising & Marketing", type: "expense" as const, color: "#ec4899" },
  { name: "Rent & Workspace", type: "expense" as const, color: "#14b8a6" },
  { name: "Utilities", type: "expense" as const, color: "#06b6d4" },
  { name: "Payroll & Contractors", type: "expense" as const, color: "#a855f7" },
  { name: "Insurance", type: "expense" as const, color: "#64748b" },
  { name: "Bank Fees", type: "expense" as const, color: "#78716c" },
  { name: "Taxes & Licenses", type: "expense" as const, color: "#dc2626" },
  { name: "Hardware & Equipment", type: "expense" as const, color: "#0ea5e9" },
  { name: "Education & Training", type: "expense" as const, color: "#d946ef" },
  { name: "Subscriptions", type: "expense" as const, color: "#6366f1" },
  { name: "Uncategorized", type: "expense" as const, color: "#9ca3af" },
];

async function seed() {
  console.log("Seeding default categories...");

  for (const cat of defaultCategories) {
    await db
      .insert(categories)
      .values(cat)
      .onConflictDoNothing({ target: categories.name });
  }

  console.log(`Seeded ${defaultCategories.length} categories.`);
}

seed().catch(console.error);
