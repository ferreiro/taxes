"use client";

import { useState } from "react";

interface MerchantIconProps {
  /** The merchant name to display as label */
  name?: string;
  /** The merchant's website URL (e.g. "https://google.com") — used for favicon */
  website?: string | null;
  /** Fallback domain (e.g. "google") — used if no website */
  domain?: string;
  size?: number;
  className?: string;
  showLabel?: boolean;
}

export function MerchantIcon({
  name,
  website,
  domain,
  size = 16,
  className = "",
  showLabel = true,
}: MerchantIconProps) {
  const [imgError, setImgError] = useState(false);

  // Resolve the favicon domain from website URL or domain prop
  const faviconDomain = website
    ? website.replace(/^https?:\/\//, "").replace(/\/.*$/, "")
    : domain || "";

  const displayLabel = name || faviconDomain;

  if (!faviconDomain && !displayLabel) return null;

  return (
    <span className={`inline-flex items-center gap-1.5 ${className}`}>
      {!faviconDomain || imgError ? (
        <span
          className="inline-flex items-center justify-center rounded bg-muted text-[10px] font-medium text-muted-foreground shrink-0"
          style={{ width: size, height: size }}
        >
          {displayLabel.charAt(0).toUpperCase()}
        </span>
      ) : (
        <img
          src={`https://www.google.com/s2/favicons?domain=${faviconDomain}&sz=${size * 2}`}
          alt=""
          width={size}
          height={size}
          className="shrink-0 rounded-sm"
          onError={() => setImgError(true)}
        />
      )}
      {showLabel && (
        <span className="truncate">{displayLabel}</span>
      )}
    </span>
  );
}
