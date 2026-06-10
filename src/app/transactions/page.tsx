"use client";

import { Suspense, useEffect, useState, useCallback } from "react";
import { useSearchParams } from "next/navigation";
import { YearSelector } from "@/components/year-selector";
import { TransactionTable } from "@/components/transaction-table";
import { AddTransactionDialog } from "@/components/add-transaction-dialog";
import { TransactionDetailSidebar } from "@/components/transaction-detail-sidebar";
import { MerchantIcon } from "@/components/merchant-icon";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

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
  merchantId: number | null;
  merchantDomain: string | null;
  merchantName: string | null;
  merchantWebsite: string | null;
  merchantNotes: string | null;
}

interface Category {
  id: number;
  name: string;
  type: string;
  color: string;
}

export default function TransactionsPage() {
  return (
    <Suspense>
      <TransactionsContent />
    </Suspense>
  );
}

function TransactionsContent() {
  const searchParams = useSearchParams();
  const [year, setYear] = useState(
    searchParams.get("year") || new Date().getFullYear().toString()
  );
  const [txns, setTxns] = useState<Transaction[]>([]);
  const [cats, setCats] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedTxnId, setSelectedTxnId] = useState<number | null>(
    searchParams.get("txn") ? parseInt(searchParams.get("txn")!) : null
  );

  // React to searchParams changes (e.g. Cmd+K navigation while already on this page)
  useEffect(() => {
    const txnParam = searchParams.get("txn");
    const yearParam = searchParams.get("year");
    const merchantParam = searchParams.get("merchant");
    if (txnParam) setSelectedTxnId(parseInt(txnParam));
    if (yearParam) setYear(yearParam);
    if (merchantParam) {
      setSelectedMerchant({
        description: merchantParam,
        merchantName: null,
        merchantDomain: merchantParam,
        type: "expense",
      });
    }
  }, [searchParams]);

  const [selectedMerchant, setSelectedMerchant] = useState<{
    description: string;
    merchantName: string | null;
    merchantDomain: string | null;
    type: string;
  } | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [txnRes, catRes] = await Promise.all([
        fetch(`/api/transactions?year=${year}`),
        fetch("/api/categories"),
      ]);
      const txnData = await txnRes.json();
      const catData = await catRes.json();
      setTxns(txnData.transactions || []);
      setCats(catData.categories || []);
    } catch (err) {
      console.error("Failed to fetch:", err);
    }
    setLoading(false);
  }, [year]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleUpdateCategory = async (
    transactionId: number,
    categoryId: number
  ) => {
    const res = await fetch("/api/transactions", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: transactionId, categoryId }),
    });
    const data = await res.json();
    if (data.bulkUpdated > 0) {
      console.log(`Category rule saved — also updated ${data.bulkUpdated} other transaction(s) for the same merchant.`);
    }
    fetchData();
  };

  const handleDelete = async (transactionId: number) => {
    await fetch("/api/transactions", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: transactionId }),
    });
    fetchData();
  };

  const handleAdd = async (txn: {
    date: string;
    description: string;
    amount: number;
    type: "income" | "expense";
    categoryId: number | null;
  }) => {
    await fetch("/api/transactions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(txn),
    });
    fetchData();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Transactions</h1>
          <p className="text-muted-foreground">
            All your income and expenses
          </p>
        </div>
        <div className="flex items-center gap-3">
          <YearSelector value={year} onChange={setYear} />
          <AddTransactionDialog categories={cats} onAdd={handleAdd} />
        </div>
      </div>

      {loading ? (
        <div className="text-center py-12 text-muted-foreground">
          Loading...
        </div>
      ) : (
        <TransactionTable
          transactions={txns}
          categories={cats}
          onUpdateCategory={handleUpdateCategory}
          onDelete={handleDelete}
          onRowClick={setSelectedTxnId}
        />
      )}

      <TransactionDetailSidebar
        transactionId={selectedTxnId}
        onClose={() => {
          setSelectedTxnId(null);
          setSelectedMerchant(null);
        }}
        onMerchantClick={setSelectedMerchant}
      />

      {selectedMerchant && (
        <MerchantTransactionsPanel
          description={selectedMerchant.description}
          merchantName={selectedMerchant.merchantName}
          merchantDomain={selectedMerchant.merchantDomain}
          selectedTxnId={selectedTxnId}
          onSelectTransaction={setSelectedTxnId}
          onClose={() => setSelectedMerchant(null)}
        />
      )}
    </div>
  );
}

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(amount);
}

function MerchantTransactionsPanel({
  description,
  merchantName,
  merchantDomain,
  selectedTxnId,
  onSelectTransaction,
  onClose,
}: {
  description: string;
  merchantName: string | null;
  merchantDomain: string | null;
  selectedTxnId: number | null;
  onSelectTransaction: (id: number) => void;
  onClose: () => void;
}) {
  const [allTxns, setAllTxns] = useState<Transaction[]>([]);
  const [yearFilter, setYearFilter] = useState("all");
  const [sortBy, setSortBy] = useState<"recent" | "amount">("recent");
  const [loading, setLoading] = useState(true);
  const [notes, setNotes] = useState("");
  const [editingNotes, setEditingNotes] = useState(false);
  const [merchantId, setMerchantId] = useState<number | null>(null);
  const label = merchantName || description;

  useEffect(() => {
    setLoading(true);
    const param = merchantDomain
      ? `merchantDomain=${encodeURIComponent(merchantDomain)}`
      : `description=${encodeURIComponent(description)}`;
    fetch(`/api/transactions?year=all&${param}`)
      .then((r) => r.json())
      .then((data) => {
        const txns = data.transactions || [];
        setAllTxns(txns);
        if (txns.length > 0 && txns[0].merchantId) {
          setMerchantId(txns[0].merchantId);
          setNotes(txns[0].merchantNotes || "");
        }
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [description, merchantDomain]);

  const saveNotes = async (value: string) => {
    if (!merchantId) return;
    setNotes(value);
    setEditingNotes(false);
    await fetch("/api/merchants", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: merchantId, notes: value || null }),
    });
  };

  const years = Array.from(
    new Set(allTxns.map((t) => t.date.slice(0, 4)))
  ).sort((a, b) => b.localeCompare(a));

  const filtered =
    yearFilter === "all"
      ? allTxns
      : allTxns.filter((t) => t.date.startsWith(yearFilter));

  const sortedFiltered =
    sortBy === "amount"
      ? [...filtered].sort((a, b) => b.amount - a.amount)
      : filtered;

  const total = filtered.reduce((sum, t) => sum + t.amount, 0);

  return (
    <div className={`fixed top-0 h-full w-[440px] max-w-[40vw] bg-background border-l shadow-xl z-50 flex flex-col ${selectedTxnId && selectedTxnId > 0 ? "right-[480px]" : "right-0"}`}>
      {/* Header */}
      <div className="p-4 border-b space-y-3">
        <div className="flex items-center justify-between">
          <MerchantIcon
            name={label}
            domain={merchantDomain || undefined}
            size={24}
            showLabel={true}
            className="text-lg font-semibold"
          />
          <Button
            variant="ghost"
            size="sm"
            className="h-8 w-8 p-0"
            onClick={onClose}
          >
            &times;
          </Button>
        </div>
        <div className="flex items-center gap-3 text-sm">
          <span className="text-xl font-bold text-red-600">
            {formatCurrency(total)}
          </span>
          <Badge variant="secondary">
            {filtered.length} transaction{filtered.length !== 1 ? "s" : ""}
          </Badge>
        </div>
        {years.length > 1 && (
          <div className="flex flex-wrap gap-1.5">
            <button
              onClick={() => setYearFilter("all")}
              className={`px-2.5 py-1 rounded-full text-xs font-medium transition-colors ${
                yearFilter === "all"
                  ? "bg-foreground text-background"
                  : "bg-muted text-muted-foreground hover:text-foreground"
              }`}
            >
              All
            </button>
            {years.map((y) => (
              <button
                key={y}
                onClick={() => setYearFilter(y)}
                className={`px-2.5 py-1 rounded-full text-xs font-medium transition-colors ${
                  yearFilter === y
                    ? "bg-foreground text-background"
                    : "bg-muted text-muted-foreground hover:text-foreground"
                }`}
              >
                {y}
              </button>
            ))}
          </div>
        )}
        {/* Notes */}
        {merchantId && (
          editingNotes ? (
            <textarea
              autoFocus
              className="w-full text-sm border rounded-md p-2 bg-background resize-none"
              rows={2}
              defaultValue={notes}
              placeholder="Add a note about this merchant..."
              onBlur={(e) => saveNotes(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  saveNotes((e.target as HTMLTextAreaElement).value);
                }
                if (e.key === "Escape") setEditingNotes(false);
              }}
            />
          ) : notes ? (
            <button
              type="button"
              onClick={() => setEditingNotes(true)}
              className="w-full text-left bg-muted/50 rounded-md p-2 text-sm text-muted-foreground hover:bg-muted transition-colors cursor-text"
            >
              {notes}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setEditingNotes(true)}
              className="text-xs text-muted-foreground hover:text-foreground transition-colors"
            >
              + Add note
            </button>
          )
        )}
        <div className="flex items-center gap-1">
          <span className="text-xs text-muted-foreground mr-1">Sort:</span>
          <button
            onClick={() => setSortBy("recent")}
            className={`px-2.5 py-1 rounded-full text-xs font-medium transition-colors ${
              sortBy === "recent"
                ? "bg-foreground text-background"
                : "bg-muted text-muted-foreground hover:text-foreground"
            }`}
          >
            Most Recent
          </button>
          <button
            onClick={() => setSortBy("amount")}
            className={`px-2.5 py-1 rounded-full text-xs font-medium transition-colors ${
              sortBy === "amount"
                ? "bg-foreground text-background"
                : "bg-muted text-muted-foreground hover:text-foreground"
            }`}
          >
            Biggest Spend
          </button>
        </div>
      </div>

      {/* Transaction list */}
      <div className="flex-1 overflow-y-auto divide-y">
        {loading ? (
          <div className="py-8 text-center text-sm text-muted-foreground">
            Loading...
          </div>
        ) : (
          sortedFiltered.map((txn) => (
            <div
              key={txn.id}
              className={`px-4 py-3 cursor-pointer hover:bg-muted/50 space-y-1 ${
                selectedTxnId === txn.id ? "bg-muted" : ""
              }`}
              onClick={() => onSelectTransaction(txn.id)}
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium truncate">
                  {txn.description}
                </span>
                <span
                  className={`text-sm font-semibold shrink-0 ${
                    txn.type === "income" ? "text-green-600" : "text-red-600"
                  }`}
                >
                  {txn.type === "income" ? "+" : "-"}
                  {formatCurrency(txn.amount)}
                </span>
              </div>
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <span>{txn.date}</span>
                {txn.categoryName && (
                  <>
                    <span>·</span>
                    <div className="flex items-center gap-1">
                      <div
                        className="h-2 w-2 rounded-full"
                        style={{
                          backgroundColor: txn.categoryColor || "#9ca3af",
                        }}
                      />
                      <span>{txn.categoryName}</span>
                    </div>
                  </>
                )}
                <span>·</span>
                <Badge variant="outline" className="text-[10px] px-1 py-0">
                  {txn.source}
                </Badge>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
