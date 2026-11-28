import Link from "next/link";
import { Button } from "@/components/ui";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-[70dvh] max-w-xl flex-col items-center justify-center px-4 py-16 text-center">
      <p className="font-mono text-sm font-semibold text-forest">404</p>
      <h1 className="mt-3 font-display text-3xl font-semibold tracking-tight">Nothing at this address</h1>
      <p className="mt-2 text-sm leading-relaxed text-muted">
        The page may have moved, or the trade link may be incomplete. Check the link with the person who shared it.
      </p>
      <Link href="/" className="mt-7">
        <Button>Back to TradeSure</Button>
      </Link>
    </main>
  );
}
