import Link from "next/link";
import { Card, Notice, PageHeading, PageShell } from "@/components/ui";

export const metadata = {
  title: "Terms and conditions | TradeSure",
  description: "The rules for using TradeSure's Solana escrow service.",
};

export default function TermsPage() {
  return (
    <PageShell>
      <PageHeading title="Terms and conditions" description="The rules for using TradeSure. Last updated 28 November 2026." />

      <div className="space-y-5">
        <Notice tone="warn" title="Read this before you create a trade">
          TradeSure locks SPL USDC in a Solana program. It does not hold your funds, verify the quality of anyone&rsquo;s work, or replace a written contract. Only create trades you understand and can sign with a wallet you control.
        </Notice>

        <Card>
          <h2 className="font-display text-xl font-semibold">1. Using TradeSure</h2>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            TradeSure is a self-service tool for drafting and managing milestone payments. You must be old enough to form a binding agreement in your jurisdiction and legally able to use the wallet and funds you connect. You are responsible for the accuracy of everything you enter, for reviewing the terms before you sign, and for complying with laws that apply to your trade.
          </p>
        </Card>

        <Card>
          <h2 className="font-display text-xl font-semibold">2. How a trade works</h2>
          <ul className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-relaxed text-muted">
            <li>The seller describes the work, price, milestones and review window. Either party can suggest an arbitrator.</li>
            <li>The buyer reviews the terms and funds the trade. SPL USDC is transferred into a program-owned PDA, not to a TradeSure account.</li>
            <li>The seller submits evidence for each milestone. A SHA-256 fingerprint of a delivered file is recorded so the file can be checked later.</li>
            <li>The buyer approves a milestone and the program releases that portion to the seller. If the buyer does not respond before the review window ends, the program can release it automatically.</li>
            <li>Disputes can be escalated to the chosen arbitrator, whose onchain decision determines the outcome for that milestone.</li>
          </ul>
        </Card>

        <Card>
          <h2 className="font-display text-xl font-semibold">3. Your wallet and funds</h2>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            You alone control your wallet, private key and seed phrase. Never share them with anyone, including someone claiming to be TradeSure support. Transactions you sign on Solana are generally irreversible. You are responsible for network fees, for checking the wallet address and amount shown in your wallet app, and for keeping access to your wallet. TradeSure cannot recover funds sent to a wrong address or reverse a signed transaction.
          </p>
        </Card>

        <Card>
          <h2 className="font-display text-xl font-semibold">4. Evidence and public information</h2>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            Trade terms and statuses are stored on Solana and can be viewed by anyone. Files you upload are pinned to IPFS and can be accessed by anyone with the resulting link. Don&rsquo;t upload passwords, private customer data, or regulated information. You represent that you have the right to share anything you submit as evidence and that your trade description is accurate.
          </p>
        </Card>

        <Card>
          <h2 className="font-display text-xl font-semibold">5. Drafting assistant</h2>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            The drafting assistant turns text you paste into a proposed structure. It can make mistakes or flag the wrong things. It is not legal advice and does not verify the other party. You must read the draft and decide whether to sign it. When the assistant is enabled, the text you provide is processed by Anthropic as described in the <Link href="/privacy" className="font-medium text-forest underline underline-offset-2">privacy policy</Link>.
          </p>
        </Card>

        <Card>
          <h2 className="font-display text-xl font-semibold">6. Third-party services and availability</h2>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            The app relies on Solana, RPC providers, wallet apps, IPFS pinning and (when enabled) an AI provider. We don&rsquo;t control those services and can&rsquo;t guarantee they will always be available. We may change or stop offering parts of the app. Nothing here prevents you from using a block explorer or wallet directly to interact with the program.
          </p>
        </Card>

        <Card>
          <h2 className="font-display text-xl font-semibold">7. No warranty; limits of liability</h2>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            TradeSure is provided as-is. To the extent permitted by law, the team operating this deployment is not liable for lost profits, lost funds, business interruption, or claims arising from a counterparty&rsquo;s conduct, an arbitrator&rsquo;s decision, a wallet or RPC failure, or the public nature of blockchain and IPFS data. This does not limit liability that cannot lawfully be limited.
          </p>
        </Card>

        <Card>
          <h2 className="font-display text-xl font-semibold">8. Changes and disputes</h2>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            We may update these terms as the app changes; the date at the top shows the latest version. If a disagreement arises, contact the team that provided this deployment first and include the trade address so we can look at the onchain record. These terms are governed by the law applicable to the operator of this deployment, without limiting mandatory consumer protections in your jurisdiction.
          </p>
        </Card>

        <p className="text-sm leading-relaxed text-muted">
          This document is a general template for the current build. Have it reviewed by a lawyer before offering the service to the public.
        </p>
      </div>
    </PageShell>
  );
}
