"use client";

import { useEffect, useState, useCallback } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { MergeReview } from "@/components/merge-review";

interface Category {
  id: number;
  name: string;
  type: string;
  color: string;
}

interface MerchantRule {
  id: number;
  merchantDomain: string;
  merchantName: string | null;
  categoryId: number | null;
  approved: boolean;
  websiteDescription: string | null;
}

interface DuplicateCluster {
  merchants: Array<{
    id: number;
    name: string;
    domain: string;
    website: string | null;
    transactionCount: number;
    invoiceCount: number;
  }>;
  confidence: number;
  reason: string;
}

export default function CategoriesPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [rules, setRules] = useState<MerchantRule[]>([]);
  const [duplicates, setDuplicates] = useState<DuplicateCluster[]>([]);

  const fetchData = useCallback(async () => {
    const [catRes, rulesRes, dupRes] = await Promise.all([
      fetch("/api/categories"),
      fetch("/api/categorize/rules"),
      fetch("/api/merchants/duplicates"),
    ]);
    const catData = await catRes.json();
    const rulesData = await rulesRes.json();
    const dupData = await dupRes.json();
    setCategories(catData.categories || []);
    setRules(rulesData.rules || []);
    setDuplicates(dupData.duplicates || []);
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleMerge = async (keepId: number, removeId: number) => {
    await fetch("/api/merchants/merge", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ keepId, removeId }),
    });
    fetchData();
  };

  const handleDismiss = (idx: number) => {
    setDuplicates((prev) => prev.filter((_, i) => i !== idx));
  };

  const expenseCats = categories.filter((c) => c.type === "expense");
  const incomeCats = categories.filter((c) => c.type === "income");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Categories</h1>
        <p className="text-muted-foreground">
          Manage categories and merchant rules
        </p>
      </div>

      {duplicates.length > 0 && (
        <MergeReview
          clusters={duplicates}
          onMerge={handleMerge}
          onDismiss={handleDismiss}
        />
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Expense Categories</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {expenseCats.map((cat) => (
              <div key={cat.id} className="flex items-center gap-2">
                <div
                  className="h-3 w-3 rounded-full"
                  style={{ backgroundColor: cat.color }}
                />
                <span className="text-sm">{cat.name}</span>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Income Categories</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {incomeCats.map((cat) => (
              <div key={cat.id} className="flex items-center gap-2">
                <div
                  className="h-3 w-3 rounded-full"
                  style={{ backgroundColor: cat.color }}
                />
                <span className="text-sm">{cat.name}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {rules.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">
              Merchant Rules ({rules.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Merchant</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Description</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rules.map((rule) => {
                  const cat = categories.find(
                    (c) => c.id === rule.categoryId
                  );
                  return (
                    <TableRow key={rule.id}>
                      <TableCell className="font-medium">
                        {rule.merchantDomain}
                      </TableCell>
                      <TableCell>
                        {cat ? (
                          <div className="flex items-center gap-2">
                            <div
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: cat.color }}
                            />
                            {cat.name}
                          </div>
                        ) : (
                          <span className="text-muted-foreground">
                            Unassigned
                          </span>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={rule.approved ? "default" : "outline"}
                        >
                          {rule.approved ? "Approved" : "Pending"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground max-w-[200px] truncate">
                        {rule.websiteDescription || "—"}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
