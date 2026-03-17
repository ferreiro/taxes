"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { MerchantIcon } from "@/components/merchant-icon";

interface MerchantData {
  description: string;
  merchantDomain: string | null;
  merchantName: string | null;
  type: string;
  total: number;
  count: number;
}

interface IncomeExpenseBreakdownProps {
  data: MerchantData[];
  onMerchantClick?: (merchant: MerchantData) => void;
}

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(amount);
}

export function IncomeExpenseBreakdown({
  data,
  onMerchantClick,
}: IncomeExpenseBreakdownProps) {
  const expenses = data
    .filter((d) => d.type === "expense")
    .sort((a, b) => b.total - a.total);
  const incomes = data
    .filter((d) => d.type === "income")
    .sort((a, b) => b.total - a.total);

  const maxExpense = expenses[0]?.total || 1;
  const maxIncome = incomes[0]?.total || 1;

  return (
    <div className="grid gap-4 md:grid-cols-2">
      {/* Income Sources */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Income Sources</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {incomes.length === 0 && (
            <p className="text-sm text-muted-foreground">No income yet</p>
          )}
          {incomes.map((item, i) => {
            const label = item.merchantName || item.description;
            const domain = item.merchantDomain || undefined;
            return (
              <div
                key={`${item.description}-${i}`}
                className="space-y-1 cursor-pointer hover:bg-muted/50 rounded-md px-1 py-0.5 -mx-1"
                onClick={() => onMerchantClick?.(item)}
              >
                <div className="flex items-center justify-between text-sm">
                  <MerchantIcon
                    name={label}
                    domain={domain}
                    size={16}
                    showLabel={true}
                  />
                  <div className="text-right shrink-0 ml-2">
                    <span className="font-medium text-green-600">
                      {formatCurrency(item.total)}
                    </span>
                    <span className="text-xs text-muted-foreground ml-1">
                      ({item.count})
                    </span>
                  </div>
                </div>
                <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                  <div
                    className="h-full rounded-full bg-green-500"
                    style={{
                      width: `${(item.total / maxIncome) * 100}%`,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* Top Expenses */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Top Expenses</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {expenses.length === 0 && (
            <p className="text-sm text-muted-foreground">No expenses yet</p>
          )}
          {expenses.map((item, i) => {
            const label = item.merchantName || item.description;
            const domain = item.merchantDomain || undefined;
            return (
              <div
                key={`${item.description}-${i}`}
                className="space-y-1 cursor-pointer hover:bg-muted/50 rounded-md px-1 py-0.5 -mx-1"
                onClick={() => onMerchantClick?.(item)}
              >
                <div className="flex items-center justify-between text-sm">
                  <MerchantIcon
                    name={label}
                    domain={domain}
                    size={16}
                    showLabel={true}
                  />
                  <div className="text-right shrink-0 ml-2">
                    <span className="font-medium text-red-600">
                      {formatCurrency(item.total)}
                    </span>
                    <span className="text-xs text-muted-foreground ml-1">
                      ({item.count})
                    </span>
                  </div>
                </div>
                <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                  <div
                    className="h-full rounded-full bg-red-400"
                    style={{
                      width: `${(item.total / maxExpense) * 100}%`,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}
