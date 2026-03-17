"use client";

import { useEffect, useState, useCallback } from "react";
import { MercuryConnect } from "@/components/plaid-link";
import { PlaidLinkButton } from "@/components/plaid-link-button";
import { MerchantReview } from "@/components/merchant-review";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { YearSelector } from "@/components/year-selector";

interface MercuryAccount {
  id: number;
  mercuryAccountId: string;
  name: string;
  type: string | null;
  createdAt: string;
}

interface PersonalAccount {
  id: number;
  name: string;
  institutionName: string | null;
  createdAt: string;
}

interface MerchantRule {
  id: number;
  merchantDomain: string;
  merchantName: string | null;
  categoryId: number | null;
  approved: boolean;
  websiteDescription: string | null;
}

interface Category {
  id: number;
  name: string;
  type: string;
  color: string;
}

export default function OnboardingPage() {
  const [mercuryAccounts, setMercuryAccounts] = useState<MercuryAccount[]>([]);
  const [personalAccounts, setPersonalAccounts] = useState<PersonalAccount[]>(
    []
  );
  const [rules, setRules] = useState<MerchantRule[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [year, setYear] = useState(new Date().getFullYear().toString());
  const [syncing, setSyncing] = useState<string | null>(null);
  const [categorizing, setCategorizing] = useState(false);
  const [status, setStatus] = useState<string>("");
  const [rescanDialogOpen, setRescanDialogOpen] = useState(false);
  const [gmailStatus, setGmailStatus] = useState<{
    connected: boolean;
    active: boolean;
    status: string | null;
  }>({ connected: false, active: false, status: null });
  const [gmailScan, setGmailScan] = useState<{
    status: string;
    totalProcessed: number;
    totalFound: number;
    isRunning: boolean;
    lastError: string | null;
    totalSkipped?: number;
    currentQueryIndex?: number;
    totalQueries?: number;
    logs?: Array<{
      id: number;
      level: string;
      message: string;
      createdAt: string;
    }>;
  } | null>(null);

  const fetchData = useCallback(async () => {
    try {
      const [accRes, plaidRes, rulesRes, catRes, gmailRes] = await Promise.all([
        fetch("/api/accounts"),
        fetch("/api/plaid/accounts"),
        fetch("/api/categorize/rules"),
        fetch("/api/categories"),
        fetch("/api/gmail/status"),
      ]);
      const accData = await accRes.json();
      const plaidData = await plaidRes.json();
      const rulesData = await rulesRes.json();
      const catData = await catRes.json();
      const gmailData = await gmailRes.json();
      setMercuryAccounts(accData.accounts || []);
      setPersonalAccounts(plaidData.accounts || []);
      setRules(rulesData.rules || []);
      setGmailStatus(gmailData);
      setCategories(catData.categories || []);
    } catch (err) {
      console.error("Failed to fetch:", err);
    }
  }, []);

  const fetchGmailStatus = useCallback(async () => {
    try {
      const res = await fetch("/api/gmail/scan");
      const data = await res.json();
      setGmailScan(data);
      return data.isRunning;
    } catch {
      return false;
    }
  }, []);

  useEffect(() => {
    fetchData();
    fetchGmailStatus();
  }, [fetchData, fetchGmailStatus]);

  // Poll scan status while running
  useEffect(() => {
    if (!gmailScan?.isRunning) return;
    const interval = setInterval(async () => {
      const stillRunning = await fetchGmailStatus();
      if (!stillRunning) clearInterval(interval);
    }, 3000);
    return () => clearInterval(interval);
  }, [gmailScan?.isRunning, fetchGmailStatus]);

  const handleSyncAll = async () => {
    setSyncing("all");
    setStatus("Syncing all accounts...");
    let totalSynced = 0;
    try {
      for (const acc of mercuryAccounts) {
        setStatus(`Syncing ${acc.name}...`);
        const res = await fetch("/api/mercury/sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ accountId: acc.mercuryAccountId, year }),
        });
        const data = await res.json();
        if (!data.error) totalSynced += data.total || 0;
      }
      for (const acc of personalAccounts) {
        setStatus(`Syncing ${acc.name}...`);
        const res = await fetch("/api/plaid/sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ accountId: acc.id, year }),
        });
        const data = await res.json();
        if (!data.error) totalSynced += data.total || 0;
      }
      setStatus(`Synced ${totalSynced} total transactions for ${year}`);
    } catch (err) {
      setStatus("Failed to sync all accounts");
      console.error(err);
    }
    setSyncing(null);
  };

  const handleSyncMercury = async (mercuryAccountId: string) => {
    setSyncing("mercury");
    setStatus("Syncing transactions from Mercury...");
    try {
      const res = await fetch("/api/mercury/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accountId: mercuryAccountId, year }),
      });
      const data = await res.json();
      if (data.error) {
        setStatus(`Error: ${data.error}`);
      } else {
        setStatus(`Synced ${data.total} transactions from Mercury for ${year}`);
      }
    } catch (err) {
      setStatus("Failed to sync Mercury transactions");
      console.error(err);
    }
    setSyncing(null);
  };

  const handleSyncPlaid = async (accountId: number) => {
    setSyncing("plaid");
    setStatus("Syncing transactions from personal bank...");
    try {
      const res = await fetch("/api/plaid/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accountId, year }),
      });
      const data = await res.json();
      if (data.error) {
        setStatus(`Error: ${data.error}`);
      } else {
        setStatus(
          `Synced ${data.total} transactions from personal bank for ${year}`
        );
      }
    } catch (err) {
      setStatus("Failed to sync personal bank transactions");
      console.error(err);
    }
    setSyncing(null);
  };

  const handleAutoCategorize = async () => {
    setCategorizing(true);
    setStatus("AI is categorizing merchants...");
    try {
      const res = await fetch("/api/categorize/auto", { method: "POST" });
      const data = await res.json();
      setStatus(
        `Found ${data.newMerchants} new merchants, applied ${data.rulesApplied} rules`
      );
      fetchData();
    } catch (err) {
      setStatus("Failed to auto-categorize");
      console.error(err);
    }
    setCategorizing(false);
  };

  const handleConnectGmail = async () => {
    try {
      const res = await fetch("/api/gmail/connect", { method: "POST" });
      const data = await res.json();
      if (data.redirectUrl) {
        window.open(data.redirectUrl, "_blank");
      }
    } catch (err) {
      console.error("Failed to connect Gmail:", err);
    }
  };

  const startScan = async (rescan = false) => {
    setStatus(rescan ? "Starting full rescan..." : "Starting Gmail scan...");
    if (rescan) setRescanDialogOpen(false);
    try {
      const res = await fetch("/api/gmail/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ year, rescan }),
      });
      const data = await res.json();
      if (data.error) {
        setStatus(`Error: ${data.error}`);
      } else {
        setStatus(
          rescan
            ? "Full rescan started — re-processing all emails"
            : "Gmail scan started — processing emails in the background"
        );
        fetchGmailStatus();
      }
    } catch (err) {
      setStatus("Failed to start Gmail scan");
      console.error(err);
    }
  };

  const handleApproveRule = async (ruleId: number, categoryId: number) => {
    await fetch("/api/categorize/rules", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ruleId, categoryId, approved: true }),
    });
    fetchData();
  };

  const handleApproveAll = async () => {
    const pending = rules.filter((r) => !r.approved && r.categoryId);
    for (const rule of pending) {
      await fetch("/api/categorize/rules", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ruleId: rule.id,
          categoryId: rule.categoryId,
          approved: true,
        }),
      });
    }
    fetchData();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Setup</h1>
          <p className="text-muted-foreground">
            Connect accounts and categorize your transactions
          </p>
        </div>
        <div className="flex items-center gap-2">
          <YearSelector value={year} onChange={setYear} />
          <Button
            onClick={handleSyncAll}
            disabled={syncing !== null}
          >
            {syncing === "all" ? "Syncing All..." : "Sync All"}
          </Button>
        </div>
      </div>

      {status && (
        <div className="rounded-md bg-muted p-3 text-sm">{status}</div>
      )}

      {/* Step 1: Connect Mercury (Business) */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">
            1. Connect Mercury (Business)
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {mercuryAccounts.length > 0 ? (
            <div className="space-y-3">
              {mercuryAccounts.map((acc) => (
                <div
                  key={acc.id}
                  className="flex items-center justify-between p-3 border rounded-md"
                >
                  <div>
                    <p className="font-medium">{acc.name}</p>
                    {acc.type && (
                      <p className="text-sm text-muted-foreground">
                        {acc.type}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline">Connected</Badge>
                    <Button
                      size="sm"
                      onClick={() => handleSyncMercury(acc.mercuryAccountId)}
                      disabled={syncing !== null}
                    >
                      {syncing === "mercury" ? "Syncing..." : `Sync ${year}`}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div>
              <p className="text-sm text-muted-foreground mb-3">
                Connect your Mercury account to pull business transactions.
                Add your API token in Settings &rarr; API Tokens on Mercury.
              </p>
              <MercuryConnect onSuccess={fetchData} />
            </div>
          )}
        </CardContent>
      </Card>

      {/* Step 2: Connect Personal Bank (Plaid) */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">
            2. Connect Personal Bank (Optional)
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Connect your personal bank to find business expenses you paid out of
            pocket.
          </p>
          {personalAccounts.length > 0 && (
            <div className="space-y-3">
              {personalAccounts.map((acc) => (
                <div
                  key={acc.id}
                  className="flex items-center justify-between p-3 border rounded-md"
                >
                  <div>
                    <p className="font-medium">{acc.name}</p>
                    {acc.institutionName && (
                      <p className="text-sm text-muted-foreground">
                        {acc.institutionName}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline">Connected</Badge>
                    <Button
                      size="sm"
                      onClick={() => handleSyncPlaid(acc.id)}
                      disabled={syncing !== null}
                    >
                      {syncing === "plaid" ? "Syncing..." : `Sync ${year}`}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
          <PlaidLinkButton onSuccess={fetchData} />
        </CardContent>
      </Card>

      {/* Step 3: Connect Gmail */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">
            3. Scan Gmail for Expenses
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Scans emails with attachments (PDFs, invoices, receipts) to find
            business expenses. AI extracts amounts and merchants automatically.
            Previously scanned emails are skipped.
          </p>

          {gmailStatus.connected ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between p-3 border rounded-md">
                <div className="flex items-center gap-2">
                  <span className="font-medium">Gmail</span>
                  <Badge
                    variant="outline"
                    className={
                      gmailStatus.active
                        ? "border-green-500 text-green-700"
                        : "border-red-500 text-red-700"
                    }
                  >
                    {gmailStatus.active ? "Active" : gmailStatus.status || "Expired"}
                  </Badge>
                </div>
                <div className="flex items-center gap-2">
                  {!gmailStatus.active && (
                    <Button
                      onClick={handleConnectGmail}
                      size="sm"
                      variant="outline"
                      className="text-red-600 border-red-300"
                    >
                      Reconnect
                    </Button>
                  )}
                  {gmailStatus.active && (
                    <>
                      {gmailScan?.isRunning ? (
                        <Button
                          onClick={async () => {
                            await fetch("/api/gmail/scan", { method: "DELETE" });
                            fetchGmailStatus();
                            setStatus("Scan stopped");
                          }}
                          size="sm"
                          variant="outline"
                          className="text-red-600 border-red-300"
                        >
                          Stop Scan
                        </Button>
                      ) : (
                        <>
                          <Button
                            onClick={() => startScan(false)}
                            size="sm"
                          >
                            Scan {year} Emails
                          </Button>
                          <Dialog
                            open={rescanDialogOpen}
                            onOpenChange={setRescanDialogOpen}
                          >
                            <DialogTrigger
                              render={
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="text-orange-600 border-orange-300"
                                />
                              }
                            >
                              Rescan
                            </DialogTrigger>
                        <DialogContent>
                          <DialogHeader>
                            <DialogTitle>
                              Full Rescan for {year}
                            </DialogTitle>
                            <DialogDescription>
                              This will delete all previously scanned emails,
                              Gmail-sourced transactions, and email-synced
                              invoices, then re-process every email from
                              scratch with AI. This cannot be undone.
                            </DialogDescription>
                          </DialogHeader>
                          <DialogFooter>
                            <Button
                              variant="outline"
                              onClick={() => setRescanDialogOpen(false)}
                            >
                              Cancel
                            </Button>
                            <Button
                              variant="destructive"
                              onClick={() => startScan(true)}
                            >
                              Yes, Rescan Everything
                            </Button>
                          </DialogFooter>
                        </DialogContent>
                          </Dialog>
                        </>
                      )}
                    </>
                  )}
                </div>
              </div>
              <Button
                onClick={handleConnectGmail}
                variant="outline"
                size="sm"
              >
                + Connect Another Gmail Account
              </Button>
            </div>
          ) : (
            <div>
              <Button onClick={handleConnectGmail}>
                Connect Gmail
              </Button>
              <p className="text-xs text-muted-foreground mt-2">
                Opens Composio OAuth in a new tab. Come back here after
                authorizing.
              </p>
            </div>
          )}

          {/* Scan progress */}
          {gmailScan && gmailScan.status !== "idle" && (
            <div className="rounded-md border p-3 space-y-3">
              <div className="flex items-center justify-between text-sm">
                <span className="font-medium">
                  {gmailScan.isRunning
                    ? "Scanning in progress..."
                    : gmailScan.status === "completed"
                      ? "Scan complete"
                      : gmailScan.status === "error"
                        ? "Scan error"
                        : "Scan status"}
                </span>
                {gmailScan.isRunning && (
                  <span className="text-muted-foreground animate-pulse">
                    Processing...
                  </span>
                )}
              </div>
              <div className="grid grid-cols-3 gap-2 text-sm">
                <div>
                  <span className="text-muted-foreground">
                    Processed:
                  </span>{" "}
                  <span className="font-medium">
                    {gmailScan.totalProcessed}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground">
                    Expenses:
                  </span>{" "}
                  <span className="font-medium text-green-600">
                    {gmailScan.totalFound}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground">
                    Skipped:
                  </span>{" "}
                  <span className="font-medium text-zinc-400">
                    {gmailScan.totalSkipped || 0}
                  </span>
                </div>
              </div>
              {gmailScan.isRunning && gmailScan.totalQueries && (
                <div className="text-xs text-muted-foreground">
                  Query {Math.min((gmailScan.currentQueryIndex || 0) + 1, gmailScan.totalQueries)}/{gmailScan.totalQueries}
                </div>
              )}
              {gmailScan.lastError && (
                <p className="text-sm text-red-500">
                  {gmailScan.lastError}
                </p>
              )}

              {/* Scan logs */}
              {gmailScan.logs && gmailScan.logs.length > 0 && (
                <div className="mt-2">
                  <p className="text-xs font-medium text-muted-foreground mb-1">
                    Scan Log
                  </p>
                  <div className="bg-zinc-950 text-zinc-300 rounded-md p-3 max-h-64 overflow-y-auto font-mono text-xs space-y-0.5">
                    {gmailScan.logs.map((log) => (
                      <div
                        key={log.id}
                        className={
                          log.level === "error"
                            ? "text-red-400"
                            : log.level === "warn"
                              ? "text-yellow-400"
                              : "text-zinc-300"
                        }
                      >
                        <span className="text-zinc-500">
                          {new Date(log.createdAt).toLocaleTimeString()}{" "}
                        </span>
                        {log.message}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Step 4: Auto-categorize */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">
            4. Auto-Categorize Merchants
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">
            AI will analyze your merchant names, fetch their websites, and
            suggest categories. You review and approve.
          </p>
          <Button onClick={handleAutoCategorize} disabled={categorizing}>
            {categorizing ? "Categorizing..." : "Run AI Categorization"}
          </Button>
        </CardContent>
      </Card>

      {/* Step 5: Review merchant rules */}
      {rules.length > 0 && (
        <MerchantReview
          rules={rules}
          categories={categories}
          onApprove={handleApproveRule}
          onApproveAll={handleApproveAll}
        />
      )}
    </div>
  );
}
