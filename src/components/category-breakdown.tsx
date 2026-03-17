"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface CategoryData {
  categoryName: string | null;
  categoryColor: string | null;
  type: string;
  total: number;
  count: number;
}

interface CategoryBreakdownProps {
  data: CategoryData[];
}

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(amount);
}

export function CategoryBreakdown({ data }: CategoryBreakdownProps) {
  const expenses = data
    .filter((d) => d.type === "expense")
    .sort((a, b) => b.total - a.total);
  const income = data
    .filter((d) => d.type === "income")
    .sort((a, b) => b.total - a.total);

  const maxExpense = expenses[0]?.total || 1;

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Expenses by Category</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {expenses.length === 0 && (
            <p className="text-sm text-muted-foreground">No expenses yet</p>
          )}
          {expenses.map((cat) => (
            <div key={cat.categoryName || "uncategorized"} className="space-y-1">
              <div className="flex items-center justify-between text-sm">
                <div className="flex items-center gap-2">
                  <div
                    className="h-3 w-3 rounded-full"
                    style={{
                      backgroundColor: cat.categoryColor || "#9ca3af",
                    }}
                  />
                  <span>{cat.categoryName || "Uncategorized"}</span>
                </div>
                <span className="font-medium">{formatCurrency(cat.total)}</span>
              </div>
              <div className="h-2 rounded-full bg-muted overflow-hidden">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${(cat.total / maxExpense) * 100}%`,
                    backgroundColor: cat.categoryColor || "#9ca3af",
                  }}
                />
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Income by Category</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {income.length === 0 && (
            <p className="text-sm text-muted-foreground">No income yet</p>
          )}
          {income.map((cat) => (
            <div key={cat.categoryName || "uncategorized"} className="space-y-1">
              <div className="flex items-center justify-between text-sm">
                <div className="flex items-center gap-2">
                  <div
                    className="h-3 w-3 rounded-full"
                    style={{
                      backgroundColor: cat.categoryColor || "#22c55e",
                    }}
                  />
                  <span>{cat.categoryName || "Uncategorized"}</span>
                </div>
                <span className="font-medium">{formatCurrency(cat.total)}</span>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
