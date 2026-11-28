import Link from "next/link";
import { Card, Notice, PageHeading, PageShell } from "@/components/ui";

export const metadata = {
  title: "Privacy | TradeSure",
  description: "What TradeSure handles, what lives on Solana, and what you control.",
};

export default function PrivacyPage() {
  return (
    <PageShell>
      <PageHeading title="Privacy" description="What TradeSure handles, what lives on Solana, and what you control. Last updated 28 November 2026." />

      <div className="space-y-5">
        <Notice tone="info" title="The short version">
          TradeSure has no usernames or passwords. You stay in control of your wallet, and the trade terms live in a Solana program rather than a private database. Anything you write into a trade or upload as evidence can be public, so don&rsquo;t include information you wouldn&rsquo;t want a counterparty to see.
        </Notice>

        <Card>
          <h2 className="font-display text-xl font-semibold">What we handle</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-muted">
            <li><span className="font-medium text-ink">Wallet information:</span> the public address you connect, which the app uses to show your trades and to request transaction signatures.</li>
            <li><span className="font-medium text-ink">Trade details:</span> buyer, seller and arbitrator addresses, amounts, milestone descriptions, review windows and statuses. These are stored in Solana program accounts.</li>
            <li><span className="font-medium text-ink">Evidence:</span> files or links you submit for a milestone. Uploaded files are pinned to IPFS and identified by a content hash recorded on Solana.</li>
            <li><span className="font-medium text-ink">Draft text:</span> the chat, invoice or sentence you paste when creating a trade. If the AI assistant is enabled, it is sent to Anthropic to produce a draft; otherwise it is parsed in your browser.</li>
          </ul>
        </Card>

        <Card>
          <h2 className="font-display text-xl font-semibold">What is public by design</h2>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            Solana is a public blockchain. Trade accounts, wallet addresses and transaction history can be read by anyone with an explorer. IPFS content addressed by a CID is also accessible to anyone who has that CID. TradeSure can&rsquo;t delete or hide data once it has been written to either system.
          </p>
        </Card>

        <Card>
          <h2 className="font-display text-xl font-semibold">Third parties</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-muted">
            <li>Your wallet provider handles keys and signatures; TradeSure never sees your private key or seed phrase.</li>
            <li>An RPC provider reads Solana state and sends signed transactions on your behalf.</li>
            <li>If file uploads are enabled, Pinata pins evidence to IPFS so a fixed link can be shared.</li>
            <li>If the drafting assistant is enabled, Anthropic processes the text you paste to generate a structured draft.</li>
          </ul>
        </Card>

        <Card>
          <h2 className="font-display text-xl font-semibold">Cookies and accounts</h2>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            TradeSure doesn&rsquo;t require an account, a password, or tracking cookies. Your wallet connection is held by your wallet app, not by this site.
          </p>
        </Card>

        <Card>
          <h2 className="font-display text-xl font-semibold">Your choices</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-muted">
            <li>Browse the site without connecting a wallet.</li>
            <li>Paste an existing evidence link instead of uploading a file.</li>
            <li>Disconnect your wallet at any time from the wallet button in the header.</li>
            <li>Avoid putting personal, confidential or regulated information into trade descriptions or evidence.</li>
          </ul>
        </Card>

        <Notice tone="warn" title="Retention">
          Onchain records and IPFS files are not controlled by TradeSure and may persist indefinitely. If you need data removed from a counterparty&rsquo;s records, agree on that with them before you create the trade.
        </Notice>

        <p className="text-sm leading-relaxed text-muted">
          Questions about this policy for your deployment can be raised with the team that provided it. See also the <Link href="/terms" className="font-medium text-forest underline underline-offset-2">terms and conditions</Link>.
        </p>
      </div>
    </PageShell>
  );
}
