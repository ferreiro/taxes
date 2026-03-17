"use client";

import { Suspense, useEffect, useState, useCallback } from "react";
import { useSearchParams } from "next/navigation";
import { YearSelector } from "@/components/year-selector";
import { AddInvoiceDialog } from "@/components/add-invoice-dialog";
import { InvoiceDetailSidebar } from "@/components/invoice-detail-sidebar";
import { MerchantIcon } from "@/components/merchant-icon";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { MatchReview } from "@/components/match-review";
import { UnmatchedReview } from "@/components/unmatched-review";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface Invoice {
  id: number;
  source: string;
  vendor: string;
  invoiceNumber: string | null;
  amount: number;
  issueDate: string;
  dueDate: string | null;
  status: string;
  merchantId: number | null;
  merchantName: string | null;
  merchantWebsite: string | null;
  transactionId: number | null;
  emailMessageId: string | null;
  emailSubject: string | null;
  attachmentCount: number;
}

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(amount);
}

const statusColors: Record<string, string> = {
  paid: "bg-green-100 text-green-800",
  pending: "bg-yellow-100 text-yellow-800",
  overdue: "bg-red-100 text-red-800",
};

export default function InvoicesPage() {
  return (
    <Suspense>
      <InvoicesContent />
    </Suspense>
  );
}

function InvoicesContent() {
  const searchParams = useSearchParams();
  const [year, setYear] = useState(
    searchParams.get("year") || new Date().getFullYear().toString()
  );
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedInvId, setSelectedInvId] = useState<number | null>(
    searchParams.get("inv") ? parseInt(searchParams.get("inv")!) : null
  );

  // React to searchParams changes (e.g. Cmd+K navigation while already on this page)
  useEffect(() => {
    const invParam = searchParams.get("inv");
    const yearParam = searchParams.get("year");
    if (invParam) setSelectedInvId(parseInt(invParam));
    if (yearParam) setYear(yearParam);
  }, [searchParams]);

  const [selectedMerchant, setSelectedMerchant] = useState<{
    vendor: string;
    merchantName: string | null;
    merchantWebsite: string | null;
  } | null>(null);
  const [sourceFilter, setSourceFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [pendingMatchCount, setPendingMatchCount] = useState(0);
  const [showMatchReview, setShowMatchReview] = useState(false);
  const [matchSuggestions, setMatchSuggestions] = useState<unknown[]>([]);
  const [findingMatches, setFindingMatches] = useState(false);
  const [unmatchedCount, setUnmatchedCount] = useState(0);
  const [showUnmatchedReview, setShowUnmatchedReview] = useState(false);
  const [unmatchedInvoices, setUnmatchedInvoices] = useState<unknown[]>([]);

  const fetchMatchCount = useCallback(async () => {
    try {
      const res = await fetch("/api/invoices/match?count=true");
      const data = await res.json();
      setPendingMatchCount(data.count || 0);
    } catch {
      // ignore
    }
  }, []);

  const fetchUnmatchedCount = useCallback(async () => {
    try {
      const res = await fetch("/api/invoices/unmatched");
      const data = await res.json();
      setUnmatchedCount(data.invoices?.length || 0);
    } catch {
      // ignore
    }
  }, []);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/invoices?year=${year}`);
      const data = await res.json();
      setInvoices(data.invoices || []);
    } catch (err) {
      console.error("Failed to fetch invoices:", err);
    }
    setLoading(false);
    fetchMatchCount();
    fetchUnmatchedCount();
  }, [year, fetchMatchCount, fetchUnmatchedCount]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleAdd = async (inv: {
    vendor: string;
    invoiceNumber: string;
    amount: number;
    issueDate: string;
    dueDate: string;
    status: "pending" | "paid" | "overdue";
  }) => {
    await fetch("/api/invoices", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(inv),
    });
    fetchData();
  };

  const handleDelete = async (id: number) => {
    await fetch("/api/invoices", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    fetchData();
  };

  const handleFindMatches = async () => {
    setFindingMatches(true);
    try {
      const res = await fetch("/api/invoices/match", { method: "POST" });
      const data = await res.json();
      if (data.matched > 0) {
        fetchMatchCount();
      }
    } catch (err) {
      console.error("Failed to find matches:", err);
    }
    setFindingMatches(false);
  };

  const handleOpenReview = async () => {
    try {
      const res = await fetch("/api/invoices/match");
      const data = await res.json();
      setMatchSuggestions(data.matches || []);
      setShowMatchReview(true);
    } catch (err) {
      console.error("Failed to load matches:", err);
    }
  };

  const handleReviewDone = () => {
    setShowMatchReview(false);
    setMatchSuggestions([]);
    fetchData();
  };

  const handleOpenUnmatched = async () => {
    try {
      const res = await fetch("/api/invoices/unmatched");
      const data = await res.json();
      setUnmatchedInvoices(data.invoices || []);
      setShowUnmatchedReview(true);
    } catch (err) {
      console.error("Failed to load unmatched invoices:", err);
    }
  };

  const handleUnmatchedDone = () => {
    setShowUnmatchedReview(false);
    setUnmatchedInvoices([]);
    fetchData();
  };

  const filtered = invoices.filter((inv) => {
    if (sourceFilter !== "all" && inv.source !== sourceFilter) return false;
    if (statusFilter !== "all" && inv.status !== statusFilter) return false;
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Invoices</h1>
          <p className="text-muted-foreground">
            Invoices from email sync and manual entries
          </p>
        </div>
        <div className="flex items-center gap-3">
          <YearSelector value={year} onChange={setYear} />
          <AddInvoiceDialog onAdd={handleAdd} />
        </div>
      </div>

      <div className="flex gap-2">
        <Select
          value={sourceFilter}
          onValueChange={(v) => {
            if (v) setSourceFilter(v);
          }}
        >
          <SelectTrigger className="w-[160px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Sources</SelectItem>
            <SelectItem value="email_sync">Email Sync</SelectItem>
            <SelectItem value="manual">Manual</SelectItem>
          </SelectContent>
        </Select>

        <Select
          value={statusFilter}
          onValueChange={(v) => {
            if (v) setStatusFilter(v);
          }}
        >
          <SelectTrigger className="w-[140px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Status</SelectItem>
            <SelectItem value="pending">Pending</SelectItem>
            <SelectItem value="paid">Paid</SelectItem>
            <SelectItem value="overdue">Overdue</SelectItem>
          </SelectContent>
        </Select>

        <div className="ml-auto flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={findingMatches}
            onClick={handleFindMatches}
          >
            {findingMatches ? "Finding..." : "Find Matches"}
          </Button>
          <span className="text-sm text-muted-foreground">
            {filtered.length} invoices
          </span>
        </div>
      </div>

      {pendingMatchCount > 0 && (
        <div className="flex items-center justify-between rounded-md border border-blue-200 bg-blue-50 px-4 py-3">
          <p className="text-sm text-blue-900">
            <span className="font-medium">{pendingMatchCount}</span> invoice
            {pendingMatchCount !== 1 ? "s" : ""} ha
            {pendingMatchCount !== 1 ? "ve" : "s"} potential transaction matches
          </p>
          <Button size="sm" variant="outline" onClick={handleOpenReview}>
            Review Matches
          </Button>
        </div>
      )}

      {unmatchedCount > 0 && (
        <div className="flex items-center justify-between rounded-md border border-amber-200 bg-amber-50 px-4 py-3">
          <p className="text-sm text-amber-900">
            <span className="font-medium">{unmatchedCount}</span> invoice
            {unmatchedCount !== 1 ? "s" : ""} with no matching bank transaction
            — personal payments or junk?
          </p>
          <Button size="sm" variant="outline" onClick={handleOpenUnmatched}>
            Review
          </Button>
        </div>
      )}

      {loading ? (
        <div className="text-center py-12 text-muted-foreground">
          Loading...
        </div>
      ) : (
        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Vendor</TableHead>
                <TableHead>Invoice #</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Source</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead className="w-[50px]" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.length === 0 && (
                <TableRow>
                  <TableCell
                    colSpan={7}
                    className="text-center text-muted-foreground py-8"
                  >
                    No invoices found
                  </TableCell>
                </TableRow>
              )}
              {filtered.map((inv) => (
                <TableRow
                  key={inv.id}
                  className="cursor-pointer hover:bg-muted/50"
                  onClick={() => setSelectedInvId(inv.id)}
                >
                  <TableCell className="whitespace-nowrap">
                    {inv.issueDate}
                  </TableCell>
                  <TableCell>
                    {inv.merchantName || inv.merchantWebsite ? (
                      <MerchantIcon
                        name={inv.merchantName || inv.vendor}
                        website={inv.merchantWebsite}
                        size={16}
                        className="text-sm"
                      />
                    ) : (
                      <span className="text-sm">{inv.vendor}</span>
                    )}
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {inv.invoiceNumber || "-"}
                  </TableCell>
                  <TableCell>
                    <span
                      className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                        statusColors[inv.status] ||
                        "bg-gray-100 text-gray-800"
                      }`}
                    >
                      {inv.status}
                    </span>
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" className="text-xs">
                      {inv.source === "email_sync" ? "Email" : "Manual"}
                    </Badge>
                    {inv.attachmentCount > 0 && (
                      <span className="ml-1.5 text-xs text-muted-foreground">
                        {inv.attachmentCount} PDF{inv.attachmentCount > 1 ? "s" : ""}
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="text-right font-medium whitespace-nowrap text-red-600">
                    {formatCurrency(inv.amount)}
                  </TableCell>
                  <TableCell onClick={(e) => e.stopPropagation()}>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-8 w-8 p-0 text-muted-foreground hover:text-red-600"
                      onClick={() => handleDelete(inv.id)}
                    >
                      x
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <InvoiceDetailSidebar
        invoiceId={selectedInvId}
        onClose={() => {
          setSelectedInvId(null);
          setSelectedMerchant(null);
        }}
        onMerchantClick={setSelectedMerchant}
      />

      {showMatchReview && (
        <MatchReview
          matches={matchSuggestions as Parameters<typeof MatchReview>[0]["matches"]}
          onDone={handleReviewDone}
        />
      )}

      {showUnmatchedReview && (
        <UnmatchedReview
          invoices={unmatchedInvoices as Parameters<typeof UnmatchedReview>[0]["invoices"]}
          onDone={handleUnmatchedDone}
        />
      )}

      {selectedMerchant && selectedInvId && (
        <MerchantInvoicesPanel
          vendor={selectedMerchant.vendor}
          merchantName={selectedMerchant.merchantName}
          merchantWebsite={selectedMerchant.merchantWebsite}
          selectedInvId={selectedInvId}
          onSelectInvoice={setSelectedInvId}
          onClose={() => setSelectedMerchant(null)}
        />
      )}
    </div>
  );
}

function MerchantInvoicesPanel({
  vendor,
  merchantName,
  merchantWebsite,
  selectedInvId,
  onSelectInvoice,
  onClose,
}: {
  vendor: string;
  merchantName: string | null;
  merchantWebsite: string | null;
  selectedInvId: number;
  onSelectInvoice: (id: number) => void;
  onClose: () => void;
}) {
  const [allInvs, setAllInvs] = useState<Invoice[]>([]);
  const [yearFilter, setYearFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const label = merchantName || vendor;
  const domain = merchantWebsite
    ? merchantWebsite.replace(/^https?:\/\//, "").replace(/\/.*$/, "")
    : undefined;

  useEffect(() => {
    setLoading(true);
    fetch(`/api/invoices?year=all&vendor=${encodeURIComponent(vendor)}`)
      .then((r) => r.json())
      .then((data) => setAllInvs(data.invoices || []))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [vendor]);

  const years = Array.from(
    new Set(allInvs.map((inv) => inv.issueDate.slice(0, 4)))
  ).sort((a, b) => b.localeCompare(a));

  const filtered =
    yearFilter === "all"
      ? allInvs
      : allInvs.filter((inv) => inv.issueDate.startsWith(yearFilter));

  const total = filtered.reduce((sum, inv) => sum + inv.amount, 0);

  return (
    <div className="fixed right-[520px] top-0 h-full w-[440px] max-w-[40vw] bg-background border-l shadow-xl z-50 flex flex-col">
      {/* Header */}
      <div className="p-4 border-b space-y-3">
        <div className="flex items-center justify-between">
          <MerchantIcon
            name={label}
            website={merchantWebsite}
            domain={domain}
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
            {filtered.length} invoice{filtered.length !== 1 ? "s" : ""}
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
      </div>

      {/* Invoice list */}
      <div className="flex-1 overflow-y-auto divide-y">
        {loading ? (
          <div className="py-8 text-center text-sm text-muted-foreground">
            Loading...
          </div>
        ) : (
          filtered.map((inv) => (
            <div
              key={inv.id}
              className={`px-4 py-3 cursor-pointer hover:bg-muted/50 space-y-1 ${
                selectedInvId === inv.id ? "bg-muted" : ""
              }`}
              onClick={() => onSelectInvoice(inv.id)}
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium truncate">
                  {inv.invoiceNumber || inv.vendor}
                </span>
                <span className="text-sm font-semibold shrink-0 text-red-600">
                  {formatCurrency(inv.amount)}
                </span>
              </div>
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <span>{inv.issueDate}</span>
                <span>·</span>
                <span
                  className={`px-1.5 py-0 rounded-full text-[10px] font-medium ${
                    statusColors[inv.status] || "bg-gray-100 text-gray-800"
                  }`}
                >
                  {inv.status}
                </span>
                <span>·</span>
                <Badge variant="outline" className="text-[10px] px-1 py-0">
                  {inv.source === "email_sync" ? "Email" : "Manual"}
                </Badge>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
