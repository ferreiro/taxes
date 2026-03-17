"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { MerchantIcon } from "@/components/merchant-icon";

interface UnmatchedInvoice {
  id: number;
  vendor: string;
  amount: number;
  issueDate: string;
  invoiceNumber: string | null;
  source: string;
  merchantId: number | null;
  merchantName: string | null;
  merchantDomain: string | null;
  merchantWebsite: string | null;
  emailFrom: string | null;
  emailSubject: string | null;
  attachmentCount: number;
}

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(Math.abs(amount));
}

export function UnmatchedReview({
  invoices: initialInvoices,
  onDone,
}: {
  invoices: UnmatchedInvoice[];
  onDone: () => void;
}) {
  const [invoices, setInvoices] = useState(initialInvoices);
  const [processing, setProcessing] = useState<number | null>(null);

  const handleAction = async (
    invoiceId: number,
    action: "create_transaction" | "dismiss"
  ) => {
    setProcessing(invoiceId);
    try {
      await fetch("/api/invoices/unmatched", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ invoiceId, action }),
      });
      setInvoices((prev) => prev.filter((inv) => inv.id !== invoiceId));
    } catch (err) {
      console.error("Failed to process invoice:", err);
    }
    setProcessing(null);
  };

  const handleDismissAll = async () => {
    if (
      !confirm(
        `Dismiss all ${invoices.length} unmatched invoices? This will delete them.`
      )
    )
      return;
    setProcessing(-1);
    for (const inv of invoices) {
      try {
        await fetch("/api/invoices/unmatched", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ invoiceId: inv.id, action: "dismiss" }),
        });
      } catch {
        // continue
      }
    }
    setInvoices([]);
    setProcessing(null);
  };

  if (invoices.length === 0) {
    return (
      <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center">
        <div className="bg-background rounded-lg p-8 max-w-md text-center space-y-4">
          <p className="text-lg font-medium">All invoices reviewed!</p>
          <Button onClick={onDone}>Close</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center overflow-y-auto py-8">
      <div className="bg-background rounded-lg max-w-2xl w-full mx-4 max-h-[90vh] flex flex-col">
        <div className="p-4 border-b flex items-center justify-between shrink-0">
          <div>
            <h2 className="text-lg font-semibold">Unmatched Invoices</h2>
            <p className="text-sm text-muted-foreground">
              {invoices.length} invoice{invoices.length !== 1 ? "s" : ""} with
              no matching bank transaction
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleDismissAll}
              disabled={processing !== null}
            >
              Dismiss All
            </Button>
            <Button variant="ghost" size="sm" onClick={onDone}>
              &times;
            </Button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y">
          {invoices.map((inv) => (
            <div key={inv.id} className="p-4 space-y-3">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2">
                    {inv.merchantWebsite ? (
                      <MerchantIcon
                        name={inv.merchantName || inv.vendor}
                        website={inv.merchantWebsite}
                        size={18}
                        className="text-sm font-medium"
                      />
                    ) : (
                      <span className="text-sm font-medium">{inv.vendor}</span>
                    )}
                    {inv.attachmentCount > 0 && (
                      <Badge variant="outline" className="text-[10px]">
                        {inv.attachmentCount} PDF
                        {inv.attachmentCount > 1 ? "s" : ""}
                      </Badge>
                    )}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {inv.issueDate}
                    {inv.emailFrom && <span> &middot; {inv.emailFrom}</span>}
                  </div>
                  {inv.emailSubject && (
                    <p className="text-xs text-muted-foreground truncate">
                      {inv.emailSubject}
                    </p>
                  )}
                </div>
                <div className="text-right shrink-0">
                  <div className="text-lg font-bold text-red-600">
                    {formatCurrency(inv.amount)}
                  </div>
                </div>
              </div>

              <div className="flex gap-2 justify-end">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={processing === inv.id || processing === -1}
                  onClick={() => handleAction(inv.id, "dismiss")}
                >
                  Dismiss
                </Button>
                <Button
                  size="sm"
                  disabled={processing === inv.id || processing === -1}
                  onClick={() => handleAction(inv.id, "create_transaction")}
                >
                  {processing === inv.id
                    ? "..."
                    : "Create Transaction"}
                </Button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
