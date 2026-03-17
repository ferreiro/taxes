"use client";

import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { MerchantIcon } from "@/components/merchant-icon";

interface Transaction {
  id: number;
  date: string;
  description: string;
  amount: number;
  type: string;
  categoryName: string | null;
  categoryColor: string | null;
  source: string;
  merchantDomain: string | null;
  merchantName: string | null;
  merchantWebsite: string | null;
}

interface TransactionDetail {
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
  accountId: number | null;
  externalId: string | null;
  rawData: string | null;
  createdAt: string;
}

interface Attachment {
  id: number;
  filename: string;
  mimeType: string;
  size: number | null;
  createdAt: string;
}

interface MerchantTransactionsSidebarProps {
  description: string;
  merchantName: string | null;
  merchantDomain: string | null;
  type: string;
  year: string;
  month: string | null;
  total: number;
  count: number;
  onClose: () => void;
}

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(amount);
}

function formatFileSize(bytes: number | null): string {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function MerchantTransactionsSidebar({
  description,
  merchantName,
  merchantDomain,
  type,
  year,
  month,
  total,
  count,
  onClose,
}: MerchantTransactionsSidebarProps) {
  const [txns, setTxns] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [sortBy, setSortBy] = useState<"recent" | "amount">("recent");
  const [selectedTxnId, setSelectedTxnId] = useState<number | null>(null);
  const [txnDetail, setTxnDetail] = useState<TransactionDetail | null>(null);
  const [txnAttachments, setTxnAttachments] = useState<Attachment[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [previewAttachmentId, setPreviewAttachmentId] = useState<number | null>(null);

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams({ year, type, description });
    if (month) params.set("month", month);

    fetch(`/api/transactions?${params}`)
      .then((r) => r.json())
      .then((data) => setTxns(data.transactions || []))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [year, month, type, description]);

  useEffect(() => {
    if (!selectedTxnId) {
      setTxnDetail(null);
      setTxnAttachments([]);
      setPreviewAttachmentId(null);
      return;
    }
    setDetailLoading(true);
    fetch(`/api/transactions/${selectedTxnId}`)
      .then((r) => r.json())
      .then((data) => {
        setTxnDetail(data.transaction);
        setTxnAttachments(data.attachments || []);
      })
      .catch(console.error)
      .finally(() => setDetailLoading(false));
  }, [selectedTxnId]);

  const label = merchantName || description;
  const isExpense = type === "expense";
  const detailOpen = selectedTxnId !== null;

  const sortedTxns = useMemo(() => {
    if (sortBy === "amount") {
      return [...txns].sort((a, b) => b.amount - a.amount);
    }
    return txns; // API already returns by date desc
  }, [txns, sortBy]);

  return (
    <>
      {/* Backdrop */}
      <div className="fixed inset-0 bg-black/20 z-40" onClick={onClose} />

      {/* Transaction detail panel (slides in to the left of merchant list) */}
      {detailOpen && (
        <div className="fixed right-[520px] top-0 h-full w-[440px] max-w-[40vw] bg-background border-l shadow-xl z-50 flex flex-col">
          <div className="flex items-center justify-between p-4 border-b">
            <h2 className="font-semibold text-lg">Transaction Details</h2>
            <Button
              variant="ghost"
              size="sm"
              className="h-8 w-8 p-0"
              onClick={() => setSelectedTxnId(null)}
            >
              &times;
            </Button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {detailLoading ? (
              <div className="text-center py-12 text-muted-foreground">
                Loading...
              </div>
            ) : txnDetail ? (
              <>
                {/* Amount + Date */}
                <div className="text-center py-4">
                  <div
                    className={`text-3xl font-bold ${
                      txnDetail.type === "income" ? "text-green-600" : "text-red-600"
                    }`}
                  >
                    {txnDetail.type === "income" ? "+" : "-"}
                    {formatCurrency(txnDetail.amount)}
                  </div>
                  <div className="text-sm text-muted-foreground mt-1">
                    {txnDetail.date}
                  </div>
                </div>

                {/* Description + Merchant */}
                <div className="space-y-2 px-1">
                  <p className="font-medium text-base">{txnDetail.description}</p>
                  {(txnDetail.merchantName || txnDetail.merchantDomain) && (
                    <MerchantIcon
                      name={txnDetail.merchantName || undefined}
                      website={txnDetail.merchantWebsite}
                      domain={txnDetail.merchantDomain || undefined}
                      size={20}
                      className="text-sm text-muted-foreground"
                    />
                  )}
                </div>

                <Separator />

                {/* Details */}
                <div className="space-y-3">
                  <DetailRow
                    label="Type"
                    value={
                      <Badge variant={txnDetail.type === "income" ? "default" : "secondary"}>
                        {txnDetail.type}
                      </Badge>
                    }
                  />
                  <DetailRow
                    label="Category"
                    value={
                      txnDetail.categoryName ? (
                        <div className="flex items-center gap-2">
                          <div
                            className="h-3 w-3 rounded-full"
                            style={{ backgroundColor: txnDetail.categoryColor || "#9ca3af" }}
                          />
                          {txnDetail.categoryName}
                        </div>
                      ) : (
                        <span className="text-muted-foreground">Uncategorized</span>
                      )
                    }
                  />
                  <DetailRow
                    label="Source"
                    value={<Badge variant="outline">{txnDetail.source}</Badge>}
                  />
                  {txnDetail.externalId && (
                    <DetailRow
                      label="External ID"
                      value={
                        <span className="text-xs font-mono break-all">
                          {txnDetail.externalId}
                        </span>
                      }
                    />
                  )}
                  <DetailRow
                    label="Created"
                    value={new Date(txnDetail.createdAt).toLocaleString()}
                  />
                </div>

                <Separator />

                {/* Attachments */}
                <div>
                  <h3 className="font-medium mb-2">
                    Attachments ({txnAttachments.length})
                  </h3>
                  {txnAttachments.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No attachments</p>
                  ) : (
                    <div className="space-y-2">
                      {txnAttachments.map((att) => (
                        <div
                          key={att.id}
                          className="flex items-center justify-between p-2 border rounded-md text-sm"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <svg
                              className="h-4 w-4 text-red-500 shrink-0"
                              fill="none"
                              viewBox="0 0 24 24"
                              stroke="currentColor"
                              strokeWidth={2}
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z"
                              />
                            </svg>
                            <span className="truncate">{att.filename}</span>
                            {att.size && (
                              <span className="text-muted-foreground shrink-0">
                                {formatFileSize(att.size)}
                              </span>
                            )}
                          </div>
                          <div className="flex gap-1 shrink-0">
                            {att.mimeType === "application/pdf" && (
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-7 text-xs"
                                onClick={() =>
                                  setPreviewAttachmentId(
                                    previewAttachmentId === att.id ? null : att.id
                                  )
                                }
                              >
                                {previewAttachmentId === att.id ? "Hide" : "Preview"}
                              </Button>
                            )}
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 text-xs"
                              onClick={() =>
                                window.open(`/api/attachments/${att.id}`, "_blank")
                              }
                            >
                              Open
                            </Button>
                          </div>
                        </div>
                      ))}

                      {previewAttachmentId && (
                        <div className="border rounded-md overflow-hidden">
                          <iframe
                            src={`/api/attachments/${previewAttachmentId}`}
                            className="w-full h-[500px]"
                            title="PDF Preview"
                          />
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="text-center py-12 text-muted-foreground">
                Transaction not found
              </div>
            )}
          </div>
        </div>
      )}

      {/* Merchant transactions list (right side) */}
      <div className="fixed right-0 top-0 h-full w-[520px] max-w-[90vw] bg-background border-l shadow-xl z-50 flex flex-col">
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
            <span
              className={`text-xl font-bold ${isExpense ? "text-red-600" : "text-green-600"}`}
            >
              {formatCurrency(total)}
            </span>
            <Badge variant={isExpense ? "secondary" : "default"}>
              {count} transaction{count !== 1 ? "s" : ""}
            </Badge>
            <span className="text-muted-foreground">
              {month
                ? `${new Date(`${year}-${month}-01`).toLocaleString("en", { month: "long" })} ${year}`
                : year}
            </span>
          </div>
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

        {/* Transactions list */}
        <div className="flex-1 overflow-y-auto">
          {loading ? (
            <div className="text-center py-12 text-muted-foreground">
              Loading...
            </div>
          ) : txns.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              No transactions found
            </div>
          ) : (
            <div className="divide-y">
              {sortedTxns.map((txn) => (
                <div
                  key={txn.id}
                  className={`px-4 py-3 cursor-pointer hover:bg-muted/50 space-y-1 ${
                    selectedTxnId === txn.id ? "bg-muted" : ""
                  }`}
                  onClick={() =>
                    setSelectedTxnId(selectedTxnId === txn.id ? null : txn.id)
                  }
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">
                      {txn.description}
                    </span>
                    <span
                      className={`text-sm font-semibold ${isExpense ? "text-red-600" : "text-green-600"}`}
                    >
                      {isExpense ? "-" : "+"}
                      {formatCurrency(txn.amount)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span>{txn.date}</span>
                    {txn.categoryName && (
                      <>
                        <Separator orientation="vertical" className="h-3" />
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
                    <Separator orientation="vertical" className="h-3" />
                    <Badge
                      variant="outline"
                      className="text-[10px] px-1 py-0"
                    >
                      {txn.source}
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  );
}

function DetailRow({
  label,
  value,
}: {
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div className="flex justify-between items-start gap-4">
      <span className="text-sm text-muted-foreground shrink-0">{label}</span>
      <div className="text-sm text-right">{value}</div>
    </div>
  );
}
