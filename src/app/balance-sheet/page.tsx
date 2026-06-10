"use client";

import { useEffect, useState, useCallback } from "react";
import { YearSelector } from "@/components/year-selector";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";

interface Summary {
  year: string;
  totalIncome: number;
  totalExpenses: number;
  netProfit: number;
  transactionCount: number;
  byCategory: Array<{
    categoryName: string | null;
    categoryColor: string | null;
    type: string;
    total: number;
    count: number;
  }>;
}

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(amount);
}

export default function BalanceSheetPage() {
  const [year, setYear] = useState(new Date().getFullYear().toString());
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchSummary = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/transactions/summary?year=${year}`);
      const data = await res.json();
      setSummary(data);
    } catch (err) {
      console.error("Failed to fetch summary:", err);
    }
    setLoading(false);
  }, [year]);

  useEffect(() => {
    fetchSummary();
  }, [fetchSummary]);

  const incomeCategories =
    summary?.byCategory.filter((c) => c.type === "income").sort((a, b) => b.total - a.total) || [];
  const expenseCategories =
    summary?.byCategory.filter((c) => c.type === "expense").sort((a, b) => b.total - a.total) || [];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between print:hidden">
        <div>
          <h1 className="text-2xl font-bold">Balance Sheet</h1>
          <p className="text-muted-foreground">
            Income & Expense Summary for your accountant
          </p>
        </div>
        <div className="flex items-center gap-3">
          <YearSelector value={year} onChange={setYear} />
          <Button
            variant="outline"
            onClick={() =>
              window.open(`/api/export/balance-csv?year=${year}`, "_blank")
            }
          >
            Export CSV
          </Button>
          <Button onClick={() => window.print()} variant="outline">
            Print
          </Button>
          <Button
            onClick={() => window.open(`/api/export/zip?year=${year}`, "_blank")}
          >
            Export All ({year}) — ZIP
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="text-center py-12 text-muted-foreground">
          Loading...
        </div>
      ) : summary ? (
        <div className="max-w-2xl mx-auto space-y-8 print:space-y-6">
          {/* Header */}
          <div className="text-center space-y-1">
            <h2 className="text-xl font-bold">
              Income & Expense Statement
            </h2>
            <p className="text-muted-foreground">
              For the Year Ended December 31, {year}
            </p>
          </div>

          {/* Income Section */}
          <div>
            <h3 className="font-semibold text-lg mb-3">Income</h3>
            <div className="space-y-2">
              {incomeCategories.length === 0 && (
                <p className="text-sm text-muted-foreground pl-4">
                  No income recorded
                </p>
              )}
              {incomeCategories.map((cat) => (
                <div
                  key={cat.categoryName}
                  className="flex justify-between pl-4"
                >
                  <span>{cat.categoryName || "Uncategorized"}</span>
                  <span>{formatCurrency(cat.total)}</span>
                </div>
              ))}
            </div>
            <Separator className="my-2" />
            <div className="flex justify-between font-semibold">
              <span>Total Income</span>
              <span className="text-green-600">
                {formatCurrency(summary.totalIncome)}
              </span>
            </div>
          </div>

          {/* Expenses Section */}
          <div>
            <h3 className="font-semibold text-lg mb-3">Expenses</h3>
            <div className="space-y-2">
              {expenseCategories.length === 0 && (
                <p className="text-sm text-muted-foreground pl-4">
                  No expenses recorded
                </p>
              )}
              {expenseCategories.map((cat) => (
                <div
                  key={cat.categoryName}
                  className="flex justify-between pl-4"
                >
                  <span>{cat.categoryName || "Uncategorized"}</span>
                  <span>{formatCurrency(cat.total)}</span>
                </div>
              ))}
            </div>
            <Separator className="my-2" />
            <div className="flex justify-between font-semibold">
              <span>Total Expenses</span>
              <span className="text-red-600">
                {formatCurrency(summary.totalExpenses)}
              </span>
            </div>
          </div>

          {/* Net */}
          <div>
            <Separator className="my-2" />
            <div className="flex justify-between text-xl font-bold pt-2">
              <span>
                Net {summary.netProfit >= 0 ? "Profit" : "Loss"}
              </span>
              <span
                className={
                  summary.netProfit >= 0
                    ? "text-green-600"
                    : "text-red-600"
                }
              >
                {formatCurrency(summary.netProfit)}
              </span>
            </div>
          </div>

          {/* Footer */}
          <div className="text-center text-xs text-muted-foreground pt-8">
            <p>
              Generated on {new Date().toLocaleDateString()} | {summary.transactionCount} total transactions
            </p>
          </div>
        </div>
      ) : null}
    </div>
  );
}
