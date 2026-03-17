"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { Command } from "cmdk";
import { useRouter } from "next/navigation";
import {
  ArrowRightLeft,
  FileText,
  Search,
  ArrowUpDown,
  DollarSign,
  Store,
} from "lucide-react";

type TxnResult = {
  id: number;
  date: string;
  description: string;
  amount: number;
  type: "income" | "expense";
  categoryName: string | null;
  merchantName: string | null;
};

type InvResult = {
  id: number;
  vendor: string;
  invoiceNumber: string | null;
  amount: number;
  issueDate: string;
  status: string;
  merchantName: string | null;
};

type MerchantResult = {
  domain: string;
  name: string | null;
  categoryName: string | null;
  categoryColor: string | null;
  approved: boolean;
};

export function CommandMenu() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [txns, setTxns] = useState<TxnResult[]>([]);
  const [invs, setInvs] = useState<InvResult[]>([]);
  const [merch, setMerch] = useState<MerchantResult[]>([]);
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const debounceRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  // Cmd+K listener
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((o) => !o);
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  // Search with debounce
  const search = useCallback((value: string) => {
    setQuery(value);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (!value.trim()) {
      setTxns([]);
      setInvs([]);
      setMerch([]);
      return;
    }
    debounceRef.current = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/search?q=${encodeURIComponent(value.trim())}`
        );
        const data = await res.json();
        setTxns(data.transactions || []);
        setInvs(data.invoices || []);
        setMerch(data.merchants || []);
      } catch {
        // silently fail
      } finally {
        setLoading(false);
      }
    }, 250);
  }, []);

  function formatAmount(amount: number, type?: string) {
    const prefix = type === "income" ? "+" : "-";
    return `${prefix}$${amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }

  function formatDate(date: string) {
    return new Date(date + "T00:00:00").toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  }

  const hasResults = txns.length > 0 || invs.length > 0 || merch.length > 0;
  const hasQuery = query.trim().length > 0;

  return (
    <Command.Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) {
          setQuery("");
          setTxns([]);
          setInvs([]);
          setMerch([]);
        }
      }}
      label="Search"
      shouldFilter={false}
      overlayClassName="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs"
      contentClassName="fixed z-50 top-[20%] left-1/2 -translate-x-1/2 w-full max-w-lg bg-background rounded-xl ring-1 ring-foreground/10 shadow-2xl overflow-hidden"
    >
      <div className="flex items-center gap-2 border-b px-3">
        <Search className="h-4 w-4 text-muted-foreground shrink-0" />
        <Command.Input
          value={query}
          onValueChange={search}
          placeholder="Search transactions, invoices, merchants..."
          className="h-12 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
        />
        {loading && (
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-muted-foreground border-t-transparent shrink-0" />
        )}
      </div>

      <Command.List className="max-h-80 overflow-y-auto p-2">
        <Command.Empty className="py-8 text-center text-sm text-muted-foreground">
          {hasQuery ? "No results found." : "Start typing to search..."}
        </Command.Empty>

        {merch.length > 0 && (
          <Command.Group
            heading="Merchants"
            className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted-foreground"
          >
            {merch.map((m) => (
              <Command.Item
                key={`merchant-${m.domain}`}
                value={`merchant ${m.domain} ${m.name || ""}`}
                onSelect={() => {
                  setOpen(false);
                  router.push(`/transactions?merchant=${encodeURIComponent(m.domain)}`);
                }}
                className="flex items-center gap-3 rounded-lg px-2 py-2 text-sm cursor-pointer data-[selected=true]:bg-accent"
              >
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-500/10 text-violet-600">
                  <Store className="h-4 w-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-medium truncate">
                    {m.name || m.domain}
                  </div>
                  <div className="text-xs text-muted-foreground truncate">
                    {m.domain}
                    {m.categoryName ? ` · ${m.categoryName}` : ""}
                  </div>
                </div>
                {m.categoryColor && (
                  <div
                    className="h-2.5 w-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: m.categoryColor }}
                  />
                )}
              </Command.Item>
            ))}
          </Command.Group>
        )}

        {txns.length > 0 && (
          <Command.Group
            heading="Transactions"
            className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted-foreground"
          >
            {txns.map((t) => (
              <Command.Item
                key={`txn-${t.id}`}
                value={`txn ${t.description} ${t.merchantName || ""}`}
                onSelect={() => {
                  setOpen(false);
                  const year = t.date.slice(0, 4);
                  router.push(`/transactions?year=${year}&txn=${t.id}`);
                }}
                className="flex items-center gap-3 rounded-lg px-2 py-2 text-sm cursor-pointer data-[selected=true]:bg-accent"
              >
                <div
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${t.type === "income" ? "bg-emerald-500/10 text-emerald-600" : "bg-red-500/10 text-red-500"}`}
                >
                  <DollarSign className="h-4 w-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-medium truncate">
                    {t.merchantName || t.description}
                  </div>
                  <div className="text-xs text-muted-foreground truncate">
                    {t.merchantName ? t.description + " · " : ""}
                    {formatDate(t.date)}
                    {t.categoryName ? ` · ${t.categoryName}` : ""}
                  </div>
                </div>
                <span
                  className={`text-sm font-medium tabular-nums shrink-0 ${t.type === "income" ? "text-emerald-600" : "text-red-500"}`}
                >
                  {formatAmount(t.amount, t.type)}
                </span>
              </Command.Item>
            ))}
          </Command.Group>
        )}

        {invs.length > 0 && (
          <Command.Group
            heading="Invoices"
            className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted-foreground"
          >
            {invs.map((inv) => (
              <Command.Item
                key={`inv-${inv.id}`}
                value={`inv ${inv.vendor} ${inv.invoiceNumber || ""}`}
                onSelect={() => {
                  setOpen(false);
                  const year = inv.issueDate.slice(0, 4);
                  router.push(`/invoices?year=${year}&inv=${inv.id}`);
                }}
                className="flex items-center gap-3 rounded-lg px-2 py-2 text-sm cursor-pointer data-[selected=true]:bg-accent"
              >
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-500/10 text-blue-600">
                  <FileText className="h-4 w-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-medium truncate">
                    {inv.merchantName || inv.vendor}
                  </div>
                  <div className="text-xs text-muted-foreground truncate">
                    {inv.invoiceNumber ? `#${inv.invoiceNumber} · ` : ""}
                    {formatDate(inv.issueDate)}
                    {` · ${inv.status}`}
                  </div>
                </div>
                <span className="text-sm font-medium tabular-nums shrink-0">
                  ${inv.amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </Command.Item>
            ))}
          </Command.Group>
        )}

        {!hasResults && !hasQuery && (
          <>
            <Command.Group
              heading="Quick Links"
              className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted-foreground"
            >
              <Command.Item
                onSelect={() => { setOpen(false); router.push("/transactions"); }}
                className="flex items-center gap-3 rounded-lg px-2 py-2 text-sm cursor-pointer data-[selected=true]:bg-accent"
              >
                <ArrowRightLeft className="h-4 w-4 text-muted-foreground" />
                <span>Transactions</span>
              </Command.Item>
              <Command.Item
                onSelect={() => { setOpen(false); router.push("/invoices"); }}
                className="flex items-center gap-3 rounded-lg px-2 py-2 text-sm cursor-pointer data-[selected=true]:bg-accent"
              >
                <FileText className="h-4 w-4 text-muted-foreground" />
                <span>Invoices</span>
              </Command.Item>
              <Command.Item
                onSelect={() => { setOpen(false); router.push("/categories"); }}
                className="flex items-center gap-3 rounded-lg px-2 py-2 text-sm cursor-pointer data-[selected=true]:bg-accent"
              >
                <ArrowUpDown className="h-4 w-4 text-muted-foreground" />
                <span>Categories</span>
              </Command.Item>
              <Command.Item
                onSelect={() => { setOpen(false); router.push("/balance-sheet"); }}
                className="flex items-center gap-3 rounded-lg px-2 py-2 text-sm cursor-pointer data-[selected=true]:bg-accent"
              >
                <DollarSign className="h-4 w-4 text-muted-foreground" />
                <span>Balance Sheet</span>
              </Command.Item>
            </Command.Group>
          </>
        )}
      </Command.List>

      <div className="border-t px-3 py-2 flex items-center gap-4 text-xs text-muted-foreground">
        <span className="flex items-center gap-1">
          <kbd className="px-1.5 py-0.5 rounded bg-muted font-mono text-[10px]">↑↓</kbd>
          navigate
        </span>
        <span className="flex items-center gap-1">
          <kbd className="px-1.5 py-0.5 rounded bg-muted font-mono text-[10px]">↵</kbd>
          select
        </span>
        <span className="flex items-center gap-1">
          <kbd className="px-1.5 py-0.5 rounded bg-muted font-mono text-[10px]">esc</kbd>
          close
        </span>
      </div>
    </Command.Dialog>
  );
}
