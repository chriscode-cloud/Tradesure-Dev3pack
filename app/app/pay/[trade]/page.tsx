import { PayView } from "@/components/pay/PayView";

export default async function PayPage({ params }: { params: Promise<{ trade: string }> }) {
  const { trade } = await params;
  return <PayView address={trade} />;
}
