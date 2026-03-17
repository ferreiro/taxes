"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface BurnRateCardProps {
  avgMonthlyExpenses: number;
  avgMonthlyIncome: number;
  monthlyBurn: number;
  monthsWithData: number;
}

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(amount);
}

export function BurnRateCard({
  avgMonthlyExpenses,
  avgMonthlyIncome,
  monthlyBurn,
  monthsWithData,
}: BurnRateCardProps) {
  const [cashBalance, setCashBalance] = useState<string>("");

  const cash = parseFloat(cashBalance) || 0;
  const netBurn = monthlyBurn > 0 ? monthlyBurn : 0; // only show runway if burning
  const runway = netBurn > 0 ? Math.floor(cash / netBurn) : null;

  const isProfit = monthlyBurn <= 0;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Burn Rate & Runway</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-3 gap-4">
          <div>
            <p className="text-xs text-muted-foreground">Avg Monthly Income</p>
            <p className="text-lg font-semibold text-green-600">
              {formatCurrency(avgMonthlyIncome)}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Avg Monthly Expenses</p>
            <p className="text-lg font-semibold text-red-600">
              {formatCurrency(avgMonthlyExpenses)}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Monthly Net Burn</p>
            <p
              className={`text-lg font-semibold ${isProfit ? "text-green-600" : "text-red-600"}`}
            >
              {isProfit ? "+" : "-"}
              {formatCurrency(Math.abs(monthlyBurn))}
            </p>
          </div>
        </div>

        <div className="text-xs text-muted-foreground">
          Based on {monthsWithData} month{monthsWithData !== 1 ? "s" : ""} of data
        </div>

        {/* Runway calculator */}
        <div className="border-t pt-4 space-y-2">
          <div className="flex items-center gap-3">
            <label className="text-sm text-muted-foreground whitespace-nowrap">
              Cash in bank:
            </label>
            <div className="relative flex-1">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">
                $
              </span>
              <input
                type="number"
                value={cashBalance}
                onChange={(e) => setCashBalance(e.target.value)}
                placeholder="Enter current balance"
                className="w-full pl-7 pr-3 py-1.5 border rounded-md text-sm bg-background"
              />
            </div>
          </div>
          {cash > 0 && (
            <div className="flex items-center gap-2">
              <span className="text-sm text-muted-foreground">Runway:</span>
              {runway !== null ? (
                <span
                  className={`text-lg font-bold ${runway < 6 ? "text-red-600" : runway < 12 ? "text-yellow-600" : "text-green-600"}`}
                >
                  {runway} month{runway !== 1 ? "s" : ""}
                </span>
              ) : (
                <span className="text-lg font-bold text-green-600">
                  Profitable
                </span>
              )}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
