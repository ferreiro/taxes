"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

interface MatchSuggestion {
  id: number;
  confidence: number;
  reasoning: string;
  invoiceId: number;
  invoiceVendor: string;
  invoiceAmount: number;
  invoiceDate: string;
  invoiceNumber: string | null;
  invoiceSource: string;
  transactionId: number;
  transactionDescription: string;
  transactionAmount: number;
  transactionDate: string;
  transactionSource: string;
  merchantName: string | null;
  merchantDomain: string | null;
}

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(Math.abs(amount));
}

function confidenceColor(c: number): string {
  if (c >= 0.8) return "bg-green-100 text-green-800";
  if (c >= 0.5) return "bg-yellow-100 text-yellow-800";
  return "bg-red-100 text-red-800";
}

export function MatchReview({
  matches: initialMatches,
  onDone,
}: {
  matches: MatchSuggestion[];
  onDone: () => void;
}) {
  const [matches, setMatches] = useState(initialMatches);
  const [processing, setProcessing] = useState<number | null>(null);

  const handleAction = async (matchId: number, action: "approve" | "reject") => {
    setProcessing(matchId);
    try {
      await fetch("/api/invoices/match/approve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ matchId, action }),
      });
      setMatches((prev) => prev.filter((m) => m.id !== matchId));
    } catch (err) {
      console.error("Failed to process match:", err);
    }
    setProcessing(null);
  };

  if (matches.length === 0) {
    return (
      <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center">
        <div className="bg-background rounded-lg p-8 max-w-md text-center space-y-4">
          <p className="text-lg font-medium">All matches reviewed!</p>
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
            <h2 className="text-lg font-semibold">Review Matches</h2>
            <p className="text-sm text-muted-foreground">
              {matches.length} pending match{matches.length !== 1 ? "es" : ""}
            </p>
          </div>
          <Button variant="ghost" size="sm" onClick={onDone}>
            &times;
          </Button>
        </div>

        <div className="flex-1 overflow-y-auto divide-y">
          {matches.map((match) => (
            <div key={match.id} className="p-4 space-y-3">
              {/* Confidence badge */}
              <div className="flex items-center gap-2">
                <span
                  className={`text-xs px-2 py-0.5 rounded-full font-medium ${confidenceColor(match.confidence)}`}
                >
                  {Math.round(match.confidence * 100)}% confidence
                </span>
                <span className="text-xs text-muted-foreground">
                  {match.reasoning}
                </span>
              </div>

              {/* Side by side: Invoice vs Transaction */}
              <div className="grid grid-cols-2 gap-4">
                {/* Invoice */}
                <div className="rounded-md border p-3 space-y-1.5">
                  <div className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                    Invoice
                  </div>
                  <div className="font-medium text-sm">{match.invoiceVendor}</div>
                  <div className="text-lg font-bold text-red-600">
                    {formatCurrency(match.invoiceAmount)}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {match.invoiceDate}
                  </div>
                  {match.invoiceNumber && (
                    <div className="text-xs text-muted-foreground">
                      #{match.invoiceNumber}
                    </div>
                  )}
                  <Badge variant="outline" className="text-[10px]">
                    {match.invoiceSource === "email_sync" ? "Email" : "Manual"}
                  </Badge>
                </div>

                {/* Transaction */}
                <div className="rounded-md border p-3 space-y-1.5">
                  <div className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                    Transaction
                  </div>
                  <div className="font-medium text-sm truncate">
                    {match.merchantName || match.transactionDescription}
                  </div>
                  <div className="text-lg font-bold text-red-600">
                    {formatCurrency(match.transactionAmount)}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {match.transactionDate}
                  </div>
                  {match.merchantDomain && (
                    <div className="text-xs text-muted-foreground">
                      {match.merchantDomain}
                    </div>
                  )}
                  <Badge variant="outline" className="text-[10px]">
                    {match.transactionSource}
                  </Badge>
                </div>
              </div>

              {/* Actions */}
              <div className="flex gap-2 justify-end">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={processing === match.id}
                  onClick={() => handleAction(match.id, "reject")}
                >
                  Reject
                </Button>
                <Button
                  size="sm"
                  disabled={processing === match.id}
                  onClick={() => handleAction(match.id, "approve")}
                >
                  {processing === match.id ? "..." : "Approve"}
                </Button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
