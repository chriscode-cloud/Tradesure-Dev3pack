import { TradeView } from "@/components/trade/TradeView";

export default async function TradePage({ params }: { params: Promise<{ trade: string }> }) {
  const { trade } = await params;
  return <TradeView address={trade} />;
}
