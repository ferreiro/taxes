"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface CategoryExpense {
  categoryId: number | null;
  categoryName: string | null;
  type: string;
  total: number;
}

interface ExpenseDeltaCardProps {
  current: CategoryExpense[];
  previous: CategoryExpense[];
  prevTotalExpenses: number;
  currentTotalExpenses: number;
  periodLabel: string; // e.g. "vs 2025" or "vs Feb"
}

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(amount);
}

function formatPercent(value: number): string {
  if (!isFinite(value)) return "new";
  const sign = value > 0 ? "+" : "";
  return `${sign}${value.toFixed(0)}%`;
}

export function ExpenseDeltaCard({
  current,
  previous,
  prevTotalExpenses,
  currentTotalExpenses,
  periodLabel,
}: ExpenseDeltaCardProps) {
  // Build a map of category -> { current, previous, delta }
  const categoryMap = new Map<
    string,
    { name: string; current: number; previous: number }
  >();

  for (const c of current) {
    const name = c.categoryName || "Uncategorized";
    categoryMap.set(name, {
      name,
      current: c.total,
      previous: 0,
    });
  }

  for (const p of previous) {
    const name = p.categoryName || "Uncategorized";
    const existing = categoryMap.get(name);
    if (existing) {
      existing.previous = p.total;
    } else {
      categoryMap.set(name, {
        name,
        current: 0,
        previous: p.total,
      });
    }
  }

  const deltas = Array.from(categoryMap.values())
    .map((item) => ({
      ...item,
      delta: item.current - item.previous,
      percent:
        item.previous > 0
          ? ((item.current - item.previous) / item.previous) * 100
          : item.current > 0
            ? Infinity
            : 0,
    }))
    .filter((d) => d.delta !== 0)
    .sort((a, b) => b.delta - a.delta);

  const totalDelta = currentTotalExpenses - prevTotalExpenses;
  const totalDeltaPercent =
    prevTotalExpenses > 0
      ? ((currentTotalExpenses - prevTotalExpenses) / prevTotalExpenses) * 100
      : 0;

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="text-lg">Expense Changes</CardTitle>
          <span className="text-xs text-muted-foreground">{periodLabel}</span>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {/* Total delta summary */}
        <div className="flex items-center justify-between pb-3 border-b">
          <span className="text-sm font-medium">Total Expenses</span>
          <div className="text-right">
            <span className="font-medium">{formatCurrency(currentTotalExpenses)}</span>
            {prevTotalExpenses > 0 && (
              <span
                className={`text-xs ml-2 ${totalDelta > 0 ? "text-red-600" : "text-green-600"}`}
              >
                {totalDelta > 0 ? "\u2191" : "\u2193"} {formatPercent(totalDeltaPercent)}
              </span>
            )}
          </div>
        </div>

        {deltas.length === 0 && (
          <p className="text-sm text-muted-foreground">
            No category changes to show
          </p>
        )}

        {/* Growing expenses (bad) */}
        {deltas
          .filter((d) => d.delta > 0)
          .map((d) => (
            <div
              key={d.name}
              className="flex items-center justify-between text-sm"
            >
              <span>{d.name}</span>
              <div className="text-right">
                <span className="text-red-600 font-medium">
                  +{formatCurrency(d.delta)}
                </span>
                <span className="text-xs text-red-500 ml-1">
                  \u2191{formatPercent(d.percent)}
                </span>
              </div>
            </div>
          ))}

        {/* Shrinking expenses (good) */}
        {deltas
          .filter((d) => d.delta < 0)
          .map((d) => (
            <div
              key={d.name}
              className="flex items-center justify-between text-sm"
            >
              <span>{d.name}</span>
              <div className="text-right">
                <span className="text-green-600 font-medium">
                  {formatCurrency(d.delta)}
                </span>
                <span className="text-xs text-green-500 ml-1">
                  \u2193{formatPercent(Math.abs(d.percent))}
                </span>
              </div>
            </div>
          ))}
      </CardContent>
    </Card>
  );
}
