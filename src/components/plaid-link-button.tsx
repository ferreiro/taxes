"use client";

import { useCallback, useState } from "react";
import { usePlaidLink } from "react-plaid-link";
import { Button } from "@/components/ui/button";

interface PlaidLinkButtonProps {
  onSuccess: () => void;
}

export function PlaidLinkButton({ onSuccess }: PlaidLinkButtonProps) {
  const [linkToken, setLinkToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const getLinkToken = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/plaid/create-link-token", {
        method: "POST",
      });
      const data = await res.json();
      if (data.error) {
        setError(data.error);
      } else {
        setLinkToken(data.link_token);
      }
    } catch (err) {
      console.error("Failed to get link token:", err);
      setError("Failed to connect. Check Plaid keys in .env.local");
    }
    setLoading(false);
  }, []);

  const { open, ready } = usePlaidLink({
    token: linkToken,
    onSuccess: async (public_token, metadata) => {
      try {
        await fetch("/api/plaid/exchange-token", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            public_token,
            institution_name: metadata.institution?.name,
          }),
        });
        onSuccess();
      } catch (err) {
        console.error("Failed to exchange token:", err);
      }
    },
  });

  return (
    <div className="space-y-2">
      {!linkToken ? (
        <Button onClick={getLinkToken} disabled={loading} size="lg">
          {loading ? "Loading..." : "Connect Personal Bank"}
        </Button>
      ) : (
        <Button onClick={() => open()} disabled={!ready} size="lg">
          {ready ? "Connect Personal Bank" : "Loading..."}
        </Button>
      )}
      {error && <p className="text-sm text-red-500">{error}</p>}
    </div>
  );
}
