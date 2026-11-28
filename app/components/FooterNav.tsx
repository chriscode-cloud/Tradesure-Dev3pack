"use client";

import Link from "next/link";
import { APP_NAV, PRODUCT_NAV } from "@/lib/nav";
import { useConnectWallet } from "@/components/ConnectWalletProvider";

export function FooterNav() {
  const { authenticated } = useConnectWallet();
  const links = authenticated ? APP_NAV : PRODUCT_NAV;

  return (
    <div className="flex flex-col gap-4 self-start sm:flex-row sm:gap-8">
      <nav className="flex flex-wrap gap-x-6 gap-y-2 text-sm font-medium text-muted" aria-label="Footer navigation">
        {links.map((link) => (
          <Link key={link.href} href={link.href} className="hover:text-forest">
            {link.label}
          </Link>
        ))}
      </nav>
      <nav className="flex flex-wrap gap-x-6 gap-y-2 border-t border-line/60 pt-3 text-sm font-medium text-muted sm:border-l sm:border-t-0 sm:pl-8 sm:pt-0" aria-label="Legal">
        <Link href="/privacy" className="hover:text-forest">Privacy</Link>
        <Link href="/terms" className="hover:text-forest">Terms and conditions</Link>
      </nav>
    </div>
  );
}
