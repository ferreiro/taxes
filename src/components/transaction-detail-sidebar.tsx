"use client";

import { useEffect, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { MerchantIcon } from "@/components/merchant-icon";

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
  notes: string | null;
  kind: string | null;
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

interface TransactionDetailSidebarProps {
  transactionId: number | null;
  onClose: () => void;
  onMerchantClick?: (merchant: {
    description: string;
    merchantName: string | null;
    merchantDomain: string | null;
    type: string;
  }) => void;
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

export function TransactionDetailSidebar({
  transactionId,
  onClose,
  onMerchantClick,
}: TransactionDetailSidebarProps) {
  const [txn, setTxn] = useState<TransactionDetail | null>(null);
  const [txnAttachments, setTxnAttachments] = useState<Attachment[]>([]);
  const [loading, setLoading] = useState(false);
  const [previewAttachmentId, setPreviewAttachmentId] = useState<number | null>(
    null
  );

  useEffect(() => {
    if (!transactionId) {
      setTxn(null);
      setTxnAttachments([]);
      return;
    }
    setLoading(true);
    fetch(`/api/transactions/${transactionId}`)
      .then((r) => r.json())
      .then((data) => {
        setTxn(data.transaction);
        setTxnAttachments(data.attachments || []);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [transactionId]);

  if (!transactionId) return null;

  return (
    <>
      {/* Backdrop */}
      <div className="fixed inset-0 bg-black/20 z-40" onClick={onClose} />

      {/* Sidebar */}
      <div className="fixed right-0 top-0 h-full w-[480px] max-w-[90vw] bg-background border-l shadow-xl z-50 flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b">
          <h2 className="font-semibold text-lg">Transaction Details</h2>
          <Button
            variant="ghost"
            size="sm"
            className="h-8 w-8 p-0"
            onClick={onClose}
          >
            &times;
          </Button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {loading ? (
            <div className="text-center py-12 text-muted-foreground">
              Loading...
            </div>
          ) : txn ? (
            <>
              {/* Amount + Date */}
              <div className="text-center py-4">
                <div
                  className={`text-3xl font-bold ${
                    txn.type === "income" ? "text-green-600" : "text-red-600"
                  }`}
                >
                  {txn.type === "income" ? "+" : "-"}
                  {formatCurrency(txn.amount)}
                </div>
                <div className="text-sm text-muted-foreground mt-1">
                  {txn.date}
                </div>
              </div>

              {/* Description + Merchant — most important info first */}
              <div className="space-y-2 px-1">
                <p className="font-medium text-base">{txn.description}</p>
                <MerchantEditRow
                  txn={txn}
                  onMerchantClick={onMerchantClick}
                  onMerchantUpdated={(updated) => setTxn(updated)}
                />
              </div>

              {/* Notes / Memo */}
              {txn.notes && (
                <div className="bg-muted/50 rounded-md p-3">
                  <p className="text-xs text-muted-foreground mb-1">Notes / Memo</p>
                  <p className="text-sm">{txn.notes}</p>
                </div>
              )}

              <Separator />

              {/* Details */}
              <div className="space-y-3">
                {txn.kind && (
                  <DetailRow
                    label="Transaction Kind"
                    value={<Badge variant="outline">{txn.kind}</Badge>}
                  />
                )}
                <DetailRow
                  label="Type"
                  value={
                    <Badge
                      variant={
                        txn.type === "income" ? "default" : "secondary"
                      }
                    >
                      {txn.type}
                    </Badge>
                  }
                />
                <DetailRow
                  label="Category"
                  value={
                    txn.categoryName ? (
                      <div className="flex items-center gap-2">
                        <div
                          className="h-3 w-3 rounded-full"
                          style={{
                            backgroundColor: txn.categoryColor || "#9ca3af",
                          }}
                        />
                        {txn.categoryName}
                      </div>
                    ) : (
                      <span className="text-muted-foreground">
                        Uncategorized
                      </span>
                    )
                  }
                />
                <DetailRow
                  label="Source"
                  value={<Badge variant="outline">{txn.source}</Badge>}
                />
                {txn.externalId && (
                  <DetailRow
                    label="External ID"
                    value={
                      <span className="text-xs font-mono break-all">
                        {txn.externalId}
                      </span>
                    }
                  />
                )}
                <DetailRow
                  label="Created"
                  value={new Date(txn.createdAt).toLocaleString()}
                />
              </div>

              {/* Raw data (collapsed) */}
              {txn.rawData && <RawDataSection rawData={txn.rawData} />}

              <Separator />

              {/* Attachments */}
              <div>
                <h3 className="font-medium mb-2">
                  Attachments ({txnAttachments.length})
                </h3>
                {txnAttachments.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    No attachments
                  </p>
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
                                  previewAttachmentId === att.id
                                    ? null
                                    : att.id
                                )
                              }
                            >
                              {previewAttachmentId === att.id
                                ? "Hide"
                                : "Preview"}
                            </Button>
                          )}
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 text-xs"
                            onClick={() =>
                              window.open(
                                `/api/attachments/${att.id}`,
                                "_blank"
                              )
                            }
                          >
                            Open
                          </Button>
                        </div>
                      </div>
                    ))}

                    {/* PDF Preview */}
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

interface MerchantOption {
  id: number;
  name: string;
  domain: string;
  website: string | null;
}

function MerchantEditRow({
  txn,
  onMerchantClick,
  onMerchantUpdated,
}: {
  txn: TransactionDetail;
  onMerchantClick?: TransactionDetailSidebarProps["onMerchantClick"];
  onMerchantUpdated: (txn: TransactionDetail) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [search, setSearch] = useState("");
  const [merchantList, setMerchantList] = useState<MerchantOption[]>([]);
  const [saving, setSaving] = useState(false);
  const [highlightIdx, setHighlightIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const hasMerchant = txn.merchantName || txn.merchantDomain;

  // Fetch merchants when opening the dropdown
  useEffect(() => {
    if (editing) {
      setSearch("");
      setHighlightIdx(0);
      fetch("/api/merchants")
        .then((r) => r.json())
        .then((data) => setMerchantList(data.merchants || []))
        .catch(console.error);
      setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [editing]);

  // Close on outside click
  useEffect(() => {
    if (!editing) return;
    const handler = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setEditing(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [editing]);

  const filtered = merchantList.filter(
    (m) =>
      m.name.toLowerCase().includes(search.toLowerCase()) ||
      m.domain.toLowerCase().includes(search.toLowerCase())
  );

  const showCreateOption = search.trim().length > 0 && !filtered.some(
    (m) => m.name.toLowerCase() === search.trim().toLowerCase()
  );

  const totalOptions = filtered.length + (showCreateOption ? 1 : 0);

  const assignMerchant = async (merchantName: string) => {
    setSaving(true);
    try {
      const res = await fetch(`/api/transactions/${txn.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ merchantName }),
      });
      if (res.ok) {
        const { transaction } = await res.json();
        onMerchantUpdated(transaction);
      }
    } catch (e) {
      console.error("Failed to update merchant", e);
    } finally {
      setSaving(false);
      setEditing(false);
    }
  };

  const clearMerchant = async () => {
    setSaving(true);
    try {
      const res = await fetch(`/api/transactions/${txn.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ merchantName: null }),
      });
      if (res.ok) {
        const { transaction } = await res.json();
        onMerchantUpdated(transaction);
      }
    } catch (e) {
      console.error("Failed to clear merchant", e);
    } finally {
      setSaving(false);
      setEditing(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      setEditing(false);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlightIdx((i) => Math.min(i + 1, totalOptions - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlightIdx((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (highlightIdx < filtered.length) {
        assignMerchant(filtered[highlightIdx].name);
      } else if (showCreateOption) {
        assignMerchant(search.trim());
      }
    }
  };

  if (editing) {
    return (
      <div ref={dropdownRef} className="relative">
        <div className="flex items-center gap-1 border rounded-md px-2 py-1 bg-background focus-within:ring-1 focus-within:ring-ring">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-muted-foreground shrink-0">
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.3-4.3" />
          </svg>
          <input
            ref={inputRef}
            type="text"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setHighlightIdx(0); }}
            onKeyDown={handleKeyDown}
            placeholder="Search merchants..."
            disabled={saving}
            className="flex-1 text-sm bg-transparent focus:outline-none"
          />
          {saving && <span className="text-xs text-muted-foreground">...</span>}
        </div>
        <div className="absolute left-0 right-0 top-full mt-1 bg-background border rounded-md shadow-lg z-10 max-h-[240px] overflow-y-auto">
          {hasMerchant && (
            <button
              type="button"
              onClick={clearMerchant}
              className="w-full text-left px-3 py-2 text-sm text-red-500 hover:bg-muted/50 border-b"
            >
              Remove merchant
            </button>
          )}
          {filtered.map((m, i) => (
            <button
              key={m.id}
              type="button"
              onClick={() => assignMerchant(m.name)}
              className={`w-full text-left px-3 py-2 text-sm flex items-center gap-2 ${
                i === highlightIdx ? "bg-muted" : "hover:bg-muted/50"
              }`}
            >
              <MerchantIcon
                name={m.name}
                domain={m.domain}
                website={m.website}
                size={16}
                className="text-sm"
              />
            </button>
          ))}
          {showCreateOption && (
            <button
              type="button"
              onClick={() => assignMerchant(search.trim())}
              className={`w-full text-left px-3 py-2 text-sm flex items-center gap-2 border-t ${
                highlightIdx === filtered.length ? "bg-muted" : "hover:bg-muted/50"
              }`}
            >
              <span className="text-muted-foreground">+</span>
              <span>Create &ldquo;{search.trim()}&rdquo;</span>
            </button>
          )}
          {filtered.length === 0 && !showCreateOption && (
            <div className="px-3 py-4 text-sm text-muted-foreground text-center">
              No merchants found
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2">
      {hasMerchant ? (
        <button
          type="button"
          className="cursor-pointer hover:opacity-70"
          onClick={() =>
            onMerchantClick?.({
              description: txn.description,
              merchantName: txn.merchantName,
              merchantDomain: txn.merchantDomain,
              type: txn.type,
            })
          }
        >
          <MerchantIcon
            name={txn.merchantName || undefined}
            website={txn.merchantWebsite}
            domain={txn.merchantDomain || undefined}
            size={20}
            className="text-sm text-muted-foreground underline"
          />
        </button>
      ) : (
        <span className="text-sm text-muted-foreground">No merchant</span>
      )}
      <button
        type="button"
        onClick={() => setEditing(true)}
        className="text-muted-foreground hover:text-foreground p-0.5"
        title="Edit merchant"
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
          <path d="m15 5 4 4" />
        </svg>
      </button>
    </div>
  );
}

function RawDataSection({ rawData }: { rawData: string }) {
  const [open, setOpen] = useState(false);

  let parsed: string;
  try {
    parsed = JSON.stringify(JSON.parse(rawData), null, 2);
  } catch {
    parsed = rawData;
  }

  return (
    <div>
      <button
        onClick={() => setOpen(!open)}
        className="text-sm text-muted-foreground hover:text-foreground flex items-center gap-1"
      >
        <span>{open ? "v" : ">"}</span> Raw Data
      </button>
      {open && (
        <pre className="mt-2 text-xs bg-muted rounded-md p-3 overflow-x-auto max-h-[300px]">
          {parsed}
        </pre>
      )}
    </div>
  );
}
