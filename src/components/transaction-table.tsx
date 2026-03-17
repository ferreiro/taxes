"use client";

import { useState } from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { MerchantIcon } from "@/components/merchant-icon";

interface Transaction {
  id: number;
  date: string;
  description: string;
  amount: number;
  type: string;
  categoryId: number | null;
  categoryName: string | null;
  categoryColor: string | null;
  source: string;
  merchantDomain: string | null;
  merchantName: string | null;
  merchantWebsite: string | null;
}

interface Category {
  id: number;
  name: string;
  type: string;
  color: string;
}

interface TransactionTableProps {
  transactions: Transaction[];
  categories: Category[];
  onUpdateCategory: (transactionId: number, categoryId: number) => void;
  onDelete?: (transactionId: number) => void;
  onRowClick?: (transactionId: number) => void;
}

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(amount);
}

export function TransactionTable({
  transactions,
  categories,
  onUpdateCategory,
  onDelete,
  onRowClick,
}: TransactionTableProps) {
  const [filter, setFilter] = useState<"all" | "income" | "expense">("all");
  const [sourceFilter, setSourceFilter] = useState<string>("all");

  const filtered = transactions.filter((t) => {
    if (filter !== "all" && t.type !== filter) return false;
    if (sourceFilter !== "all" && t.source !== sourceFilter) return false;
    return true;
  });

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <Select
          value={filter}
          onValueChange={(v) => { if (v) setFilter(v as "all" | "income" | "expense"); }}
        >
          <SelectTrigger className="w-[140px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Types</SelectItem>
            <SelectItem value="income">Income</SelectItem>
            <SelectItem value="expense">Expenses</SelectItem>
          </SelectContent>
        </Select>

        <Select value={sourceFilter} onValueChange={(v) => { if (v) setSourceFilter(v); }}>
          <SelectTrigger className="w-[140px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Sources</SelectItem>
            <SelectItem value="bank">Bank</SelectItem>
            <SelectItem value="gmail">Gmail</SelectItem>
            <SelectItem value="manual">Manual</SelectItem>
          </SelectContent>
        </Select>

        <div className="ml-auto text-sm text-muted-foreground self-center">
          {filtered.length} transactions
        </div>
      </div>

      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Date</TableHead>
              <TableHead>Description</TableHead>
              <TableHead>Merchant</TableHead>
              <TableHead>Category</TableHead>
              <TableHead>Source</TableHead>
              <TableHead className="text-right">Amount</TableHead>
              {onDelete && <TableHead className="w-[50px]" />}
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={onDelete ? 7 : 6}
                  className="text-center text-muted-foreground py-8"
                >
                  No transactions found
                </TableCell>
              </TableRow>
            )}
            {filtered.map((txn) => (
              <TableRow
                key={txn.id}
                className={onRowClick ? "cursor-pointer hover:bg-muted/50" : ""}
                onClick={() => onRowClick?.(txn.id)}
              >
                <TableCell className="whitespace-nowrap">{txn.date}</TableCell>
                <TableCell className="max-w-[300px] truncate">
                  {txn.description}
                </TableCell>
                <TableCell>
                  {(txn.merchantName || txn.merchantDomain) ? (
                    <MerchantIcon
                      name={txn.merchantName || undefined}
                      website={txn.merchantWebsite}
                      domain={txn.merchantDomain || undefined}
                      size={16}
                      className="text-sm"
                    />
                  ) : (
                    <span className="text-muted-foreground text-sm">-</span>
                  )}
                </TableCell>
                <TableCell onClick={(e) => e.stopPropagation()}>
                  <Select
                    value={txn.categoryId?.toString() || "none"}
                    onValueChange={(v) => {
                      if (v && v !== "none") onUpdateCategory(txn.id, parseInt(v));
                    }}
                  >
                    <SelectTrigger className="w-[180px] h-8">
                      <SelectValue>
                        {txn.categoryName ? (
                          <div className="flex items-center gap-2">
                            <div
                              className="h-2 w-2 rounded-full"
                              style={{
                                backgroundColor:
                                  txn.categoryColor || "#9ca3af",
                              }}
                            />
                            {txn.categoryName}
                          </div>
                        ) : (
                          <span className="text-muted-foreground">
                            Uncategorized
                          </span>
                        )}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {categories
                        .filter((c) => c.type === txn.type)
                        .map((c) => (
                          <SelectItem key={c.id} value={c.id.toString()}>
                            <div className="flex items-center gap-2">
                              <div
                                className="h-2 w-2 rounded-full"
                                style={{ backgroundColor: c.color }}
                              />
                              {c.name}
                            </div>
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </TableCell>
                <TableCell>
                  <Badge variant="outline" className="text-xs">
                    {txn.source}
                  </Badge>
                </TableCell>
                <TableCell
                  className={`text-right font-medium whitespace-nowrap ${
                    txn.type === "income" ? "text-green-600" : "text-red-600"
                  }`}
                >
                  {txn.type === "income" ? "+" : "-"}
                  {formatCurrency(txn.amount)}
                </TableCell>
                {onDelete && (
                  <TableCell onClick={(e) => e.stopPropagation()}>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-8 w-8 p-0 text-muted-foreground hover:text-red-600"
                      onClick={() => onDelete(txn.id)}
                    >
                      x
                    </Button>
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
