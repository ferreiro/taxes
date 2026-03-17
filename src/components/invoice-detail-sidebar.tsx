"use client";

import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { MerchantIcon } from "@/components/merchant-icon";

interface InvoiceDetail {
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
  emailFrom: string | null;
  emailSubject: string | null;
  emailBody: string | null;
  createdAt: string;
}

interface Attachment {
  id: number;
  filename: string;
  mimeType: string;
  size: number | null;
  createdAt: string;
}

interface InvoiceDetailSidebarProps {
  invoiceId: number | null;
  onClose: () => void;
  onMerchantClick?: (merchant: {
    vendor: string;
    merchantName: string | null;
    merchantWebsite: string | null;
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

const statusColors: Record<string, string> = {
  paid: "bg-green-100 text-green-800",
  pending: "bg-yellow-100 text-yellow-800",
  overdue: "bg-red-100 text-red-800",
};

export function InvoiceDetailSidebar({
  invoiceId,
  onClose,
  onMerchantClick,
}: InvoiceDetailSidebarProps) {
  const [inv, setInv] = useState<InvoiceDetail | null>(null);
  const [invAttachments, setInvAttachments] = useState<Attachment[]>([]);
  const [loading, setLoading] = useState(false);
  const [previewAttachmentId, setPreviewAttachmentId] = useState<number | null>(
    null
  );

  useEffect(() => {
    if (!invoiceId) {
      setInv(null);
      setInvAttachments([]);
      return;
    }
    setLoading(true);
    fetch(`/api/invoices/${invoiceId}`)
      .then((r) => r.json())
      .then((data) => {
        setInv(data.invoice);
        setInvAttachments(data.attachments || []);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [invoiceId]);

  if (!invoiceId) return null;

  return (
    <>
      <div className="fixed inset-0 bg-black/20 z-40" onClick={onClose} />

      <div className="fixed right-0 top-0 h-full w-[520px] max-w-[90vw] bg-background border-l shadow-xl z-50 flex flex-col">
        <div className="flex items-center justify-between p-4 border-b">
          <h2 className="font-semibold text-lg">Invoice Details</h2>
          <Button
            variant="ghost"
            size="sm"
            className="h-8 w-8 p-0"
            onClick={onClose}
          >
            &times;
          </Button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {loading ? (
            <div className="text-center py-12 text-muted-foreground">
              Loading...
            </div>
          ) : inv ? (
            <>
              {/* Amount + Date */}
              <div className="text-center py-4">
                <div className="text-3xl font-bold text-red-600">
                  {formatCurrency(inv.amount)}
                </div>
                <div className="text-sm text-muted-foreground mt-1">
                  {inv.issueDate}
                </div>
              </div>

              {/* Vendor + Status */}
              <div className="space-y-2 px-1">
                <div className="flex items-center justify-between">
                  <p className="font-medium text-base">{inv.vendor}</p>
                  <span
                    className={`text-xs px-2 py-1 rounded-full font-medium ${
                      statusColors[inv.status] || "bg-gray-100 text-gray-800"
                    }`}
                  >
                    {inv.status}
                  </span>
                </div>
                {(inv.merchantName || inv.merchantWebsite) && (
                  <button
                    type="button"
                    className="cursor-pointer hover:opacity-70"
                    onClick={() =>
                      onMerchantClick?.({
                        vendor: inv.vendor,
                        merchantName: inv.merchantName,
                        merchantWebsite: inv.merchantWebsite,
                      })
                    }
                  >
                    <MerchantIcon
                      name={inv.merchantName || undefined}
                      website={inv.merchantWebsite}
                      size={20}
                      className="text-sm text-muted-foreground underline"
                    />
                  </button>
                )}
              </div>

              <Separator />

              {/* Details */}
              <div className="space-y-3">
                {inv.invoiceNumber && (
                  <DetailRow label="Invoice #" value={inv.invoiceNumber} />
                )}
                <DetailRow
                  label="Source"
                  value={
                    <Badge variant="outline">
                      {inv.source === "email_sync" ? "Email Sync" : "Manual"}
                    </Badge>
                  }
                />
                {inv.dueDate && (
                  <DetailRow label="Due Date" value={inv.dueDate} />
                )}
                {inv.transactionId && (
                  <DetailRow
                    label="Transaction"
                    value={`#${inv.transactionId}`}
                  />
                )}
              </div>

              <Separator />

              {/* Attachments */}
              <div>
                <h3 className="font-medium mb-2">
                  Attachments ({invAttachments.length})
                </h3>
                {invAttachments.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    No attachments
                  </p>
                ) : (
                  <div className="space-y-2">
                    {invAttachments.map((att) => (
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

              {/* Email content — only for email_sync invoices */}
              {inv.source === "email_sync" && inv.emailFrom && (
                <>
                  <Separator />
                  <div>
                    <h3 className="font-medium mb-3">Original Email</h3>
                    <div className="bg-muted rounded-lg p-4 space-y-2 text-sm">
                      <div className="flex gap-2">
                        <span className="text-muted-foreground shrink-0">
                          From:
                        </span>
                        <span className="break-all">{inv.emailFrom}</span>
                      </div>
                      {inv.emailSubject && (
                        <div className="flex gap-2">
                          <span className="text-muted-foreground shrink-0">
                            Subject:
                          </span>
                          <span>{inv.emailSubject}</span>
                        </div>
                      )}
                      {inv.emailBody && (
                        <>
                          <Separator />
                          <EmailBodySection body={inv.emailBody} />
                        </>
                      )}
                    </div>
                  </div>
                </>
              )}
            </>
          ) : (
            <div className="text-center py-12 text-muted-foreground">
              Invoice not found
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

function extractHtml(body: string): string | null {
  // Extract just the HTML portion, stripping any plain text prefix
  const doctypeMatch = body.match(/(<!DOCTYPE[\s\S]*)/i);
  if (doctypeMatch) return doctypeMatch[1];
  const htmlMatch = body.match(/(<html[\s\S]*)/i);
  if (htmlMatch) return htmlMatch[1];
  // Check for significant HTML tags (table-based emails without <html> wrapper)
  const tagMatch = body.match(/(<table[\s\S]*)/i);
  if (tagMatch) return tagMatch[1];
  return null;
}

function EmailBodySection({ body }: { body: string }) {
  const html = extractHtml(body);

  if (!html) {
    return (
      <div>
        <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed">
          {body}
        </pre>
      </div>
    );
  }

  return (
    <div>
      <iframe
        srcDoc={html}
        sandbox=""
        className="w-full border-0 rounded bg-white"
        style={{ minHeight: 300 }}
        onLoad={(e) => {
          const iframe = e.target as HTMLIFrameElement;
          if (iframe.contentDocument) {
            iframe.style.height =
              iframe.contentDocument.documentElement.scrollHeight + "px";
          }
        }}
        title="Email content"
      />
    </div>
  );
}
