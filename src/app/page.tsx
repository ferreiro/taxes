"use client";

import { useEffect, useState, useCallback } from "react";
import { YearSelector } from "@/components/year-selector";
import { SummaryCards } from "@/components/summary-cards";
import { CategoryBreakdown } from "@/components/category-breakdown";
import { IncomeExpenseBreakdown } from "@/components/income-expense-breakdown";
import { BurnRateCard } from "@/components/burn-rate-card";
import { ExpenseDeltaCard } from "@/components/expense-delta-card";
import { MerchantTransactionsSidebar } from "@/components/merchant-transactions-sidebar";
import { Button } from "@/components/ui/button";
import Link from "next/link";

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const MONTH_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

interface Summary {
  year: string;
  month: string | null;
  totalIncome: number;
  totalExpenses: number;
  netProfit: number;
  transactionCount: number;
  byCategory: Array<{
    categoryId: number | null;
    categoryName: string | null;
    categoryColor: string | null;
    type: string;
    total: number;
    count: number;
  }>;
  byMonth: Array<{
    month: string;
    type: string;
    total: number;
  }>;
  byDay: Array<{
    day: string;
    type: string;
    total: number;
  }>;
  byMerchant: Array<{
    description: string;
    merchantDomain: string | null;
    merchantName: string | null;
    type: string;
    total: number;
    count: number;
  }>;
  burnRate: {
    avgMonthlyExpenses: number;
    avgMonthlyIncome: number;
    monthlyBurn: number;
    monthsWithData: number;
  };
  expenseDelta: {
    current: Array<{
      categoryId: number | null;
      categoryName: string | null;
      type: string;
      total: number;
    }>;
    previous: Array<{
      categoryId: number | null;
      categoryName: string | null;
      type: string;
      total: number;
    }>;
    prevTotalExpenses: number;
    prevTotalIncome: number;
  };
}

type ViewMode = "yearly" | "monthly";

export default function DashboardPage() {
  const [year, setYear] = useState(new Date().getFullYear().toString());
  const [month, setMonth] = useState<number>(new Date().getMonth() + 1); // 1-12
  const [viewMode, setViewMode] = useState<ViewMode>("yearly");
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [hasAccounts, setHasAccounts] = useState(true);
  const [selectedMerchant, setSelectedMerchant] = useState<{
    description: string;
    merchantName: string | null;
    merchantDomain: string | null;
    type: string;
    total: number;
    count: number;
  } | null>(null);

  const fetchSummary = useCallback(async () => {
    setLoading(true);
    try {
      const monthParam = viewMode === "monthly" ? `&month=${String(month).padStart(2, "0")}` : "";
      const [summaryRes, accRes, plaidRes] = await Promise.all([
        fetch(`/api/transactions/summary?year=${year}${monthParam}`),
        fetch("/api/accounts"),
        fetch("/api/plaid/accounts"),
      ]);
      const data = await summaryRes.json();
      const accData = await accRes.json();
      const plaidData = await plaidRes.json();
      setSummary(data);
      setHasAccounts(
        (accData.accounts?.length || 0) + (plaidData.accounts?.length || 0) > 0
      );
    } catch (err) {
      console.error("Failed to fetch summary:", err);
    }
    setLoading(false);
  }, [year, month, viewMode]);

  useEffect(() => {
    fetchSummary();
  }, [fetchSummary]);

  // Keyboard shortcuts: ArrowLeft/ArrowRight to navigate months or years
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      // Don't trigger if user is typing in an input/select
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }

      if (e.key === "ArrowLeft") {
        e.preventDefault();
        if (viewMode === "monthly") {
          setMonth((prev) => {
            if (prev === 1) {
              setYear((y) => String(parseInt(y) - 1));
              return 12;
            }
            return prev - 1;
          });
        } else {
          setYear((y) => String(parseInt(y) - 1));
        }
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        if (viewMode === "monthly") {
          setMonth((prev) => {
            if (prev === 12) {
              setYear((y) => String(parseInt(y) + 1));
              return 1;
            }
            return prev + 1;
          });
        } else {
          setYear((y) => String(parseInt(y) + 1));
        }
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [viewMode]);

  function goToPrevMonth() {
    if (month === 1) {
      setMonth(12);
      setYear(String(parseInt(year) - 1));
    } else {
      setMonth(month - 1);
    }
  }

  function goToNextMonth() {
    if (month === 12) {
      setMonth(1);
      setYear(String(parseInt(year) + 1));
    } else {
      setMonth(month + 1);
    }
  }

  const periodLabel =
    viewMode === "monthly"
      ? (() => {
          const prevMonth = month === 1 ? 12 : month - 1;
          return `vs ${MONTH_SHORT[prevMonth - 1]}`;
        })()
      : `vs ${parseInt(year) - 1}`;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Dashboard</h1>
          <p className="text-muted-foreground">
            Your business income & expenses at a glance
          </p>
        </div>
        <div className="flex items-center gap-3">
          {/* View mode toggle */}
          <div className="flex rounded-md border overflow-hidden text-sm">
            <button
              onClick={() => setViewMode("yearly")}
              className={`px-3 py-1.5 ${viewMode === "yearly" ? "bg-foreground text-background" : "hover:bg-muted"}`}
            >
              Yearly
            </button>
            <button
              onClick={() => setViewMode("monthly")}
              className={`px-3 py-1.5 ${viewMode === "monthly" ? "bg-foreground text-background" : "hover:bg-muted"}`}
            >
              Monthly
            </button>
          </div>

          {viewMode === "yearly" && (
            <YearSelector value={year} onChange={setYear} />
          )}

          {viewMode === "monthly" && (
            <div className="flex items-center gap-1">
              <button
                onClick={goToPrevMonth}
                className="px-2 py-1.5 border rounded-md hover:bg-muted text-sm"
              >
                &larr;
              </button>
              <span className="text-sm font-medium min-w-[120px] text-center">
                {MONTH_NAMES[month - 1]} {year}
              </span>
              <button
                onClick={goToNextMonth}
                className="px-2 py-1.5 border rounded-md hover:bg-muted text-sm"
              >
                &rarr;
              </button>
            </div>
          )}

          <Button variant="outline" render={<Link href="/onboarding" />}>
            Setup
          </Button>
          <Button
            variant="outline"
            onClick={() =>
              window.open(`/api/export/csv?year=${year}`, "_blank")
            }
          >
            Export CSV
          </Button>
        </div>
      </div>

      {!loading && !hasAccounts && (
        <div className="rounded-lg border border-blue-200 bg-blue-50 dark:border-blue-900 dark:bg-blue-950 p-4 flex items-center justify-between">
          <div>
            <p className="font-medium text-blue-900 dark:text-blue-100">
              Get started
            </p>
            <p className="text-sm text-blue-700 dark:text-blue-300">
              Connect your Mercury account or personal bank to start tracking
              income & expenses.
            </p>
          </div>
          <Button render={<Link href="/onboarding" />}>
            Connect Accounts
          </Button>
        </div>
      )}

      {loading ? (
        <div className="text-center py-12 text-muted-foreground">
          Loading...
        </div>
      ) : summary ? (
        <>
          {/* Summary cards */}
          <SummaryCards
            totalIncome={summary.totalIncome}
            totalExpenses={summary.totalExpenses}
            netProfit={summary.netProfit}
            transactionCount={summary.transactionCount}
          />

          {/* Trend chart — Monthly bars (yearly view) or Daily bars (monthly view) */}
          {viewMode === "yearly" && summary.byMonth.length > 0 && (
            <div className="rounded-md border p-4">
              <h3 className="font-medium mb-4">Monthly Trend</h3>
              <div className="grid grid-cols-12 gap-2 text-xs">
                {Array.from({ length: 12 }, (_, i) => {
                  const monthKey = `${year}-${String(i + 1).padStart(2, "0")}`;
                  const monthIncome =
                    summary.byMonth.find(
                      (m) => m.month === monthKey && m.type === "income"
                    )?.total || 0;
                  const monthExpense =
                    summary.byMonth.find(
                      (m) => m.month === monthKey && m.type === "expense"
                    )?.total || 0;

                  const maxTotal = Math.max(
                    ...summary.byMonth.map((m) => m.total),
                    1
                  );

                  const fmt = (n: number) =>
                    new Intl.NumberFormat("en-US", {
                      style: "currency",
                      currency: "USD",
                      maximumFractionDigits: 0,
                    }).format(n);

                  return (
                    <div
                      key={monthKey}
                      className="text-center cursor-pointer hover:opacity-80 group relative"
                      onClick={() => {
                        setViewMode("monthly");
                        setMonth(i + 1);
                      }}
                    >
                      {/* Tooltip */}
                      {(monthIncome > 0 || monthExpense > 0) && (
                        <div className="absolute bottom-full mb-1 left-1/2 -translate-x-1/2 hidden group-hover:block bg-foreground text-background text-xs rounded px-2.5 py-1.5 whitespace-nowrap z-10">
                          <div className="font-medium">{MONTH_SHORT[i]}</div>
                          {monthIncome > 0 && <div className="text-green-400">+{fmt(monthIncome)}</div>}
                          {monthExpense > 0 && <div className="text-red-400">-{fmt(monthExpense)}</div>}
                        </div>
                      )}
                      <div className="h-24 flex flex-col justify-end gap-0.5">
                        <div
                          className="bg-green-500 rounded-t-sm"
                          style={{
                            height: `${(monthIncome / maxTotal) * 100}%`,
                            minHeight: monthIncome > 0 ? "2px" : "0",
                          }}
                        />
                        <div
                          className="bg-red-400 rounded-b-sm"
                          style={{
                            height: `${(monthExpense / maxTotal) * 100}%`,
                            minHeight: monthExpense > 0 ? "2px" : "0",
                          }}
                        />
                      </div>
                      <div className="mt-1 text-muted-foreground">
                        {MONTH_SHORT[i]}
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="flex gap-4 mt-2 text-xs text-muted-foreground justify-center">
                <div className="flex items-center gap-1">
                  <div className="h-2 w-2 rounded-full bg-green-500" />
                  Income
                </div>
                <div className="flex items-center gap-1">
                  <div className="h-2 w-2 rounded-full bg-red-400" />
                  Expenses
                </div>
              </div>
            </div>
          )}

          {viewMode === "monthly" && (
            <DailyTrendChart
              year={year}
              month={month}
              byDay={summary.byDay}
            />
          )}

          {/* Income Sources & Top Expenses */}
          <IncomeExpenseBreakdown
            data={summary.byMerchant}
            onMerchantClick={(m) => setSelectedMerchant(m)}
          />

          {/* Burn Rate & Expense Delta side by side */}
          <div className="grid gap-4 md:grid-cols-2">
            <BurnRateCard
              avgMonthlyExpenses={summary.burnRate.avgMonthlyExpenses}
              avgMonthlyIncome={summary.burnRate.avgMonthlyIncome}
              monthlyBurn={summary.burnRate.monthlyBurn}
              monthsWithData={summary.burnRate.monthsWithData}
            />
            <ExpenseDeltaCard
              current={summary.expenseDelta.current}
              previous={summary.expenseDelta.previous}
              prevTotalExpenses={summary.expenseDelta.prevTotalExpenses}
              currentTotalExpenses={summary.totalExpenses}
              periodLabel={periodLabel}
            />
          </div>

          {/* Category Breakdown */}
          <CategoryBreakdown data={summary.byCategory} />

          {summary.transactionCount === 0 && (
            <div className="text-center py-12 border rounded-md">
              <p className="text-muted-foreground mb-4">
                No transactions for this period. Connect your bank to get started.
              </p>
              <Button
                onClick={() => (window.location.href = "/onboarding")}
              >
                Go to Setup
              </Button>
            </div>
          )}
        </>
      ) : null}

      {/* Merchant transactions sidebar */}
      {selectedMerchant && (
        <MerchantTransactionsSidebar
          description={selectedMerchant.description}
          merchantName={selectedMerchant.merchantName}
          merchantDomain={selectedMerchant.merchantDomain}
          type={selectedMerchant.type}
          year={year}
          month={viewMode === "monthly" ? String(month).padStart(2, "0") : null}
          total={selectedMerchant.total}
          count={selectedMerchant.count}
          onClose={() => setSelectedMerchant(null)}
        />
      )}
    </div>
  );
}

function DailyTrendChart({
  year,
  month,
  byDay,
}: {
  year: string;
  month: number;
  byDay: Array<{ day: string; type: string; total: number }>;
}) {
  // Calculate days in month
  const daysInMonth = new Date(parseInt(year), month, 0).getDate();

  const maxTotal = byDay.length > 0
    ? Math.max(...byDay.map((d) => d.total), 1)
    : 1;

  function formatCurrency(amount: number): string {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      maximumFractionDigits: 0,
    }).format(amount);
  }

  return (
    <div className="rounded-md border p-4">
      <h3 className="font-medium mb-4">
        Daily Trend — {MONTH_NAMES[month - 1]} {year}
      </h3>
      <div className="flex gap-[3px] text-xs items-end" style={{ height: 140 }}>
        {Array.from({ length: daysInMonth }, (_, i) => {
          const dayNum = i + 1;
          const dayStr = `${year}-${String(month).padStart(2, "0")}-${String(dayNum).padStart(2, "0")}`;
          const dayIncome =
            byDay.find((d) => d.day === dayStr && d.type === "income")?.total || 0;
          const dayExpense =
            byDay.find((d) => d.day === dayStr && d.type === "expense")?.total || 0;

          const incomeHeight = (dayIncome / maxTotal) * 100;
          const expenseHeight = (dayExpense / maxTotal) * 100;

          return (
            <div
              key={dayStr}
              className="flex-1 flex flex-col justify-end gap-0.5 group relative"
            >
              {/* Tooltip */}
              {(dayIncome > 0 || dayExpense > 0) && (
                <div className="absolute bottom-full mb-1 left-1/2 -translate-x-1/2 hidden group-hover:block bg-foreground text-background text-[10px] rounded px-2 py-1 whitespace-nowrap z-10">
                  <div>Day {dayNum}</div>
                  {dayIncome > 0 && <div className="text-green-400">+{formatCurrency(dayIncome)}</div>}
                  {dayExpense > 0 && <div className="text-red-400">-{formatCurrency(dayExpense)}</div>}
                </div>
              )}
              <div
                className="bg-green-500 rounded-t-sm w-full"
                style={{
                  height: `${incomeHeight}%`,
                  minHeight: dayIncome > 0 ? "2px" : "0",
                }}
              />
              <div
                className="bg-red-400 rounded-b-sm w-full"
                style={{
                  height: `${expenseHeight}%`,
                  minHeight: dayExpense > 0 ? "2px" : "0",
                }}
              />
            </div>
          );
        })}
      </div>
      {/* Day labels — show every 5th day + 1st and last */}
      <div className="flex gap-[3px] text-[10px] text-muted-foreground mt-1">
        {Array.from({ length: daysInMonth }, (_, i) => {
          const dayNum = i + 1;
          const show = dayNum === 1 || dayNum % 5 === 0 || dayNum === daysInMonth;
          return (
            <div key={i} className="flex-1 text-center">
              {show ? dayNum : ""}
            </div>
          );
        })}
      </div>
      <div className="flex gap-4 mt-2 text-xs text-muted-foreground justify-center">
        <div className="flex items-center gap-1">
          <div className="h-2 w-2 rounded-full bg-green-500" />
          Income
        </div>
        <div className="flex items-center gap-1">
          <div className="h-2 w-2 rounded-full bg-red-400" />
          Expenses
        </div>
      </div>
    </div>
  );
}
