"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

interface MercuryConnectProps {
  onSuccess: () => void;
}

export function MercuryConnect({ onSuccess }: MercuryConnectProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleConnect = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/mercury/accounts");
      const data = await res.json();

      if (data.error) {
        setError(data.error);
        setLoading(false);
        return;
      }

      if (!data.accounts?.length) {
        setError("No Mercury accounts found. Check your API token.");
        setLoading(false);
        return;
      }

      // Save each account to local DB
      for (const acc of data.accounts) {
        await fetch("/api/mercury/save-account", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mercuryAccountId: acc.id,
            name: acc.name,
            type: acc.type,
          }),
        });
      }

      onSuccess();
    } catch (err) {
      console.error("Failed to connect Mercury:", err);
      setError("Failed to connect. Check your API token in .env.local");
    }
    setLoading(false);
  };

  return (
    <div className="space-y-2">
      <Button onClick={handleConnect} disabled={loading} size="lg">
        {loading ? "Connecting..." : "Connect Mercury"}
      </Button>
      {error && <p className="text-sm text-red-500">{error}</p>}
    </div>
  );
}
