import { db } from "@/db";
import { merchants } from "@/db/schema";
import { eq } from "drizzle-orm";

// Common vanity prefixes on domains (e.g. "thewrightlawfirm.com" → "wrightlawfirm.com")
const DOMAIN_PREFIXES = ["the", "my", "get", "try", "use", "go", "hey", "with"];

/**
 * Strip common vanity prefixes from a domain's name part.
 * Returns null if no prefix was found.
 */
function stripDomainPrefix(domain: string): string | null {
  const dotIndex = domain.indexOf(".");
  if (dotIndex === -1) return null;
  const name = domain.substring(0, dotIndex);
  const tld = domain.substring(dotIndex);
  for (const prefix of DOMAIN_PREFIXES) {
    if (name.startsWith(prefix) && name.length > prefix.length) {
      return name.substring(prefix.length) + tld;
    }
  }
  return null;
}

/**
 * Check if a domain matches an existing merchant after stripping common prefixes.
 * Checks both directions: strip from new domain, and strip from existing domains.
 */
async function findExistingByPrefix(
  domain: string
): Promise<{ id: number; domain: string; website: string | null } | null> {
  // Strategy A: strip prefix from the NEW domain, check if stripped version exists
  const stripped = stripDomainPrefix(domain);
  if (stripped) {
    const [match] = await db
      .select()
      .from(merchants)
      .where(eq(merchants.domain, stripped))
      .limit(1);
    if (match) return { id: match.id, domain: match.domain, website: match.website };
  }

  // Strategy B: check if any existing merchant's domain, when stripped, matches new domain
  const allMerchants = await db
    .select({ id: merchants.id, domain: merchants.domain, website: merchants.website })
    .from(merchants);
  for (const m of allMerchants) {
    const mStripped = stripDomainPrefix(m.domain);
    if (mStripped === domain) {
      return { id: m.id, domain: m.domain, website: m.website };
    }
  }

  return null;
}

// Known merchant name → website domain mappings
const KNOWN_MERCHANTS: Record<string, string> = {
  google: "google.com",
  "google cloud": "cloud.google.com",
  apple: "apple.com",
  amazon: "amazon.com",
  aws: "aws.amazon.com",
  stripe: "stripe.com",
  quickbooks: "quickbooks.intuit.com",
  intuit: "intuit.com",
  mercury: "mercury.com",
  slack: "slack.com",
  notion: "notion.so",
  fly: "fly.io",
  amie: "amie.so",
  figma: "figma.com",
  github: "github.com",
  vercel: "vercel.com",
  heroku: "heroku.com",
  digitalocean: "digitalocean.com",
  cloudflare: "cloudflare.com",
  twilio: "twilio.com",
  sendgrid: "sendgrid.com",
  mailchimp: "mailchimp.com",
  zoom: "zoom.us",
  dropbox: "dropbox.com",
  spotify: "spotify.com",
  netflix: "netflix.com",
  adobe: "adobe.com",
  microsoft: "microsoft.com",
  linear: "linear.app",
  openai: "openai.com",
  anthropic: "anthropic.com",
  blossu: "blossu.com",
  rinse: "rinse.com",
  gusto: "gusto.com",
  rippling: "rippling.com",
  brex: "brex.com",
  ramp: "ramp.com",
  "emiratesusd.com": "emirates.com",
  emirates: "emirates.com",
};

/**
 * Resolves a raw merchant name (e.g. "Google Cloud" from Mercury)
 * into a clean domain key and optional website URL.
 */
function resolveMerchant(rawName: string): {
  domain: string;
  name: string;
  website: string | null;
} {
  const lower = rawName.toLowerCase().trim();

  // Check known merchants (try full name first, then first word)
  const knownWebsite =
    KNOWN_MERCHANTS[lower] ||
    KNOWN_MERCHANTS[lower.split(/\s+/)[0]];

  if (knownWebsite) {
    return {
      domain: knownWebsite.replace(/^(www\.)?/, "").split("/")[0],
      name: rawName.trim(),
      website: `https://${knownWebsite}`,
    };
  }

  // If the name already contains a domain (e.g. "Bentonow.com"), extract it
  const domainMatch = lower.match(/([a-z0-9-]+\.(com|io|co|ai|dev|app|so|us|org|net))/);
  if (domainMatch) {
    const domain = domainMatch[1];
    return {
      domain,
      name: rawName.trim(),
      website: `https://${domain}`,
    };
  }

  // If name has parenthesized part like "Float Labs (Supercut)", try the part in parens
  const parenMatch = lower.match(/\(([^)]+)\)/);
  if (parenMatch) {
    const parenName = parenMatch[1].trim();
    const parenKnown = KNOWN_MERCHANTS[parenName];
    if (parenKnown) {
      return {
        domain: parenKnown.replace(/^(www\.)?/, "").split("/")[0],
        name: rawName.trim(),
        website: `https://${parenKnown}`,
      };
    }
    // Use the parenthesized name as the domain guess
    const cleanParen = parenName.replace(/[^a-z0-9]/g, "");
    if (cleanParen) {
      return {
        domain: `${cleanParen}.com`,
        name: rawName.trim(),
        website: `https://${cleanParen}.com`,
      };
    }
  }

  // Strip bank prefixes like "APL*", "SQ*", "TST*" etc.
  const stripped = lower.replace(/^[a-z]{2,4}\*\s*/i, "").trim();
  if (stripped !== lower) {
    const strippedKnown = KNOWN_MERCHANTS[stripped] || KNOWN_MERCHANTS[stripped.split(/\s+/)[0]];
    if (strippedKnown) {
      return {
        domain: strippedKnown.replace(/^(www\.)?/, "").split("/")[0],
        name: rawName.trim(),
        website: `https://${strippedKnown}`,
      };
    }
  }

  // Fallback: use first word only (not all words concatenated), add .com
  const words = (stripped || lower).split(/\s+/);
  const firstWord = words[0].replace(/[^a-z0-9]/g, "");
  return {
    domain: firstWord ? `${firstWord}.com` : lower,
    name: rawName.trim(),
    website: firstWord ? `https://${firstWord}.com` : null,
  };
}

/**
 * Find or create a merchant by raw name.
 * Returns the merchant ID.
 */
export async function findOrCreateMerchant(
  rawName: string
): Promise<{ id: number; domain: string; website: string | null }> {
  const resolved = resolveMerchant(rawName);

  // Try to find existing
  const [existing] = await db
    .select()
    .from(merchants)
    .where(eq(merchants.domain, resolved.domain))
    .limit(1);

  if (existing) {
    return {
      id: existing.id,
      domain: existing.domain,
      website: existing.website,
    };
  }

  // Check for prefix-based duplicates (e.g. "thewrightlawfirm.com" ↔ "wrightlawfirm.com")
  const prefixMatch = await findExistingByPrefix(resolved.domain);
  if (prefixMatch) return prefixMatch;

  // Create new
  const [created] = await db
    .insert(merchants)
    .values({
      name: resolved.name,
      domain: resolved.domain,
      website: resolved.website,
    })
    .onConflictDoNothing({ target: merchants.domain })
    .returning();

  // If conflict (race condition), fetch it
  if (!created) {
    const [fetched] = await db
      .select()
      .from(merchants)
      .where(eq(merchants.domain, resolved.domain))
      .limit(1);
    return {
      id: fetched.id,
      domain: fetched.domain,
      website: fetched.website,
    };
  }

  return {
    id: created.id,
    domain: created.domain,
    website: created.website,
  };
}

/**
 * Find or create a merchant from an email address domain.
 */
export async function findOrCreateMerchantFromEmail(
  emailFrom: string,
  merchantName?: string | null
): Promise<{ id: number; domain: string; website: string | null } | null> {
  const emailDomain = emailFrom.match(/@([a-zA-Z0-9.-]+)/)?.[1];
  if (!emailDomain) return null;

  // Skip common email providers
  const skipDomains = [
    "gmail.com",
    "yahoo.com",
    "hotmail.com",
    "outlook.com",
    "icloud.com",
    "aol.com",
    "protonmail.com",
    "mail.com",
  ];
  if (skipDomains.includes(emailDomain.toLowerCase())) return null;

  const displayName = merchantName || emailDomain.split(".")[0];

  const [existing] = await db
    .select()
    .from(merchants)
    .where(eq(merchants.domain, emailDomain))
    .limit(1);

  if (existing) {
    return {
      id: existing.id,
      domain: existing.domain,
      website: existing.website,
    };
  }

  // Check for prefix-based duplicates
  const prefixMatch = await findExistingByPrefix(emailDomain);
  if (prefixMatch) return prefixMatch;

  const [created] = await db
    .insert(merchants)
    .values({
      name: displayName,
      domain: emailDomain,
      website: `https://${emailDomain}`,
    })
    .onConflictDoNothing({ target: merchants.domain })
    .returning();

  if (!created) {
    const [fetched] = await db
      .select()
      .from(merchants)
      .where(eq(merchants.domain, emailDomain))
      .limit(1);
    return fetched
      ? { id: fetched.id, domain: fetched.domain, website: fetched.website }
      : null;
  }

  return {
    id: created.id,
    domain: created.domain,
    website: created.website,
  };
}
