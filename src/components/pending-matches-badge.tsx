"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

export function InvoicesNavLink() {
  const [count, setCount] = useState(0);

  useEffect(() => {
    fetch("/api/invoices/match?count=true")
      .then((r) => r.json())
      .then((data) => setCount(data.count || 0))
      .catch(() => {});
  }, []);

  return (
    <Link
      href="/invoices"
      className="text-muted-foreground hover:text-foreground transition-colors relative"
    >
      Invoices
      {count > 0 && (
        <span className="absolute -top-1.5 -right-4 bg-blue-600 text-white text-[10px] font-bold rounded-full min-w-[16px] h-4 flex items-center justify-center px-1">
          {count}
        </span>
      )}
    </Link>
  );
}
