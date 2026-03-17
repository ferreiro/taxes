import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import Link from "next/link";
import { ChatProvider } from "@/components/chat-provider";
import { CommandMenu } from "@/components/command-menu";
import { InvoicesNavLink } from "@/components/pending-matches-badge";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Accountant",
  description: "Simple business income & expense tracker",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        <div className="min-h-screen bg-background">
          <nav className="border-b">
            <div className="max-w-6xl mx-auto px-4 h-14 flex items-center gap-6">
              <Link href="/" className="font-semibold text-lg">
                Accountant
              </Link>
              <div className="flex gap-4 text-sm flex-1">
                <Link
                  href="/"
                  className="text-muted-foreground hover:text-foreground transition-colors"
                >
                  Dashboard
                </Link>
                <Link
                  href="/transactions"
                  className="text-muted-foreground hover:text-foreground transition-colors"
                >
                  Transactions
                </Link>
                <InvoicesNavLink />
                <Link
                  href="/categories"
                  className="text-muted-foreground hover:text-foreground transition-colors"
                >
                  Categories
                </Link>
                <Link
                  href="/balance-sheet"
                  className="text-muted-foreground hover:text-foreground transition-colors"
                >
                  Balance Sheet
                </Link>
              </div>
              <kbd className="hidden sm:inline-flex items-center gap-1 rounded-md border bg-muted px-2 py-1 text-[11px] font-medium text-muted-foreground">
                <span className="text-xs">⌘</span>K
              </kbd>
              <Link
                href="/onboarding"
                className="text-muted-foreground hover:text-foreground transition-colors"
                title="Settings"
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/></svg>
              </Link>
            </div>
          </nav>
          <main className="max-w-6xl mx-auto px-4 py-6">{children}</main>
        </div>
        <ChatProvider />
        <CommandMenu />
      </body>
    </html>
  );
}
