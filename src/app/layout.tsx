import type { Metadata } from "next";
import Link from "next/link";
import { Cormorant_Garamond, Manrope } from "next/font/google";

import { QueryProvider } from "@/components/providers/query-provider";

import "@/app/globals.css";

const manrope = Manrope({
  subsets: ["latin"],
  variable: "--font-manrope",
});

const cormorant = Cormorant_Garamond({
  subsets: ["latin"],
  variable: "--font-cormorant",
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "StayBound",
  description: "A production-style booking and availability learning project.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${manrope.variable} ${cormorant.variable}`}>
      <body>
        <QueryProvider>
          <div className="page-shell min-h-screen">
            <header className="mx-auto flex w-full max-w-7xl items-center justify-between px-6 py-6">
              <Link className="headline text-4xl font-semibold tracking-tight text-ink" href="/">
                StayBound
              </Link>
              <nav className="flex items-center gap-3 text-sm text-ink/80">
                <Link className="rounded-full border border-black/10 px-4 py-2 hover:bg-white/50" href="/">
                  Explore
                </Link>
                <Link
                  className="rounded-full border border-black/10 px-4 py-2 hover:bg-white/50"
                  href="/dashboard/guest"
                >
                  Guest Trips
                </Link>
                <Link
                  className="rounded-full border border-black/10 px-4 py-2 hover:bg-white/50"
                  href="/dashboard/host"
                >
                  Host Inbox
                </Link>
              </nav>
            </header>
            <main className="mx-auto w-full max-w-7xl px-6 pb-16">{children}</main>
          </div>
        </QueryProvider>
      </body>
    </html>
  );
}
