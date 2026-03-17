"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { MerchantIcon } from "@/components/merchant-icon";

interface MerchantInfo {
  id: number;
  name: string;
  domain: string;
  website: string | null;
  transactionCount: number;
  invoiceCount: number;
}

interface DuplicateCluster {
  merchants: MerchantInfo[];
  confidence: number;
  reason: string;
}

interface MergeReviewProps {
  clusters: DuplicateCluster[];
  onMerge: (keepId: number, removeId: number) => Promise<void>;
  onDismiss: (clusterIndex: number) => void;
}

export function MergeReview({ clusters, onMerge, onDismiss }: MergeReviewProps) {
  const [processing, setProcessing] = useState<number | null>(null);
  const [selectedKeep, setSelectedKeep] = useState<Record<number, number>>({});

  if (clusters.length === 0) return null;

  const handleMerge = async (clusterIdx: number, cluster: DuplicateCluster) => {
    const keepId = selectedKeep[clusterIdx] ?? cluster.merchants[0].id;
    const removeIds = cluster.merchants
      .filter((m) => m.id !== keepId)
      .map((m) => m.id);

    setProcessing(clusterIdx);
    try {
      for (const removeId of removeIds) {
        await onMerge(keepId, removeId);
      }
    } catch (err) {
      console.error("Merge failed:", err);
    }
    setProcessing(null);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">
          Duplicate Merchants ({clusters.length} {clusters.length === 1 ? "group" : "groups"})
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          These merchants look like duplicates. Select which one to keep, then merge.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        {clusters.map((cluster, idx) => {
          const keepId = selectedKeep[idx] ?? cluster.merchants[0].id;
          return (
            <div key={idx} className="border rounded-lg p-4 space-y-3">
              <div className="flex items-center gap-2">
                <Badge variant={cluster.confidence >= 0.9 ? "default" : "outline"}>
                  {Math.round(cluster.confidence * 100)}% match
                </Badge>
                <span className="text-xs text-muted-foreground">{cluster.reason}</span>
              </div>

              <div className="space-y-2">
                {cluster.merchants.map((m) => (
                  <label
                    key={m.id}
                    className={`flex items-center gap-3 p-2 rounded-md cursor-pointer border transition-colors ${
                      keepId === m.id
                        ? "border-primary bg-primary/5"
                        : "border-transparent hover:bg-muted/50"
                    }`}
                  >
                    <input
                      type="radio"
                      name={`keep-${idx}`}
                      checked={keepId === m.id}
                      onChange={() =>
                        setSelectedKeep((prev) => ({ ...prev, [idx]: m.id }))
                      }
                      className="accent-primary"
                    />
                    <MerchantIcon
                      name={m.name}
                      domain={m.domain}
                      website={m.website}
                      size={20}
                    />
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium">{m.domain}</div>
                      {m.name !== m.domain && (
                        <div className="text-xs text-muted-foreground truncate">
                          {m.name}
                        </div>
                      )}
                    </div>
                    <div className="flex gap-3 text-xs text-muted-foreground shrink-0">
                      <span>{m.transactionCount} txns</span>
                      {m.invoiceCount > 0 && <span>{m.invoiceCount} invoices</span>}
                    </div>
                  </label>
                ))}
              </div>

              <div className="flex gap-2 justify-end">
                <button
                  className="px-3 py-1.5 text-sm rounded-md border hover:bg-muted/50 transition-colors disabled:opacity-50"
                  disabled={processing === idx}
                  onClick={() => onDismiss(idx)}
                >
                  Skip
                </button>
                <button
                  className="px-3 py-1.5 text-sm rounded-md bg-primary text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-50"
                  disabled={processing === idx}
                  onClick={() => handleMerge(idx, cluster)}
                >
                  {processing === idx ? "Merging..." : "Merge"}
                </button>
              </div>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
