export type TradeStatus =
  | "DRAFT"
  | "CREATED"
  | "FUNDED"
  | "DELIVERED"
  | "COMPLETED"
  | "CANCELLED"
  | "REFUNDED";

export type RiskLevel = "LOW" | "MEDIUM" | "HIGH";

export type AgentType = "DEAL" | "RISK" | "PAYMENT";

export type TransactionType =
  | "CREATE_TRADE"
  | "FUND_TRADE"
  | "SUBMIT_DELIVERY"
  | "APPROVE_MILESTONE"
  | "CLAIM_AFTER_TIMEOUT"
  | "REFUND_AFTER_DEADLINE"
  | "CANCEL_TRADE"
  | "REQUEST_CANCEL"
  | "ACCEPT_CANCEL"
  | "CLOSE_TRADE";

export type TransactionStatus = "PENDING" | "CONFIRMED" | "FAILED";

export interface TradeRecord {
  id: string;
  buyer_wallet: string;
  seller_wallet: string;
  title: string;
  description: string;
  amount: number;
  token_mint: string;
  delivery_deadline: string;
  delivery_requirements: string;
  acceptance_conditions: string;
  status: TradeStatus;
  on_chain_trade_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface AgentReviewRecord {
  id: string;
  trade_id: string | null;
  agent_type: AgentType;
  result: Record<string, unknown>;
  risk_level: RiskLevel | null;
  created_at: string;
}

export interface TransactionRecord {
  id: string;
  trade_id: string;
  transaction_signature: string;
  transaction_type: TransactionType;
  status: TransactionStatus;
  created_at: string;
}

export interface DealAgreementOutput {
  trade_title: string | null;
  buyer_wallet: string | null;
  seller_wallet: string | null;
  description: string;
  amount: number | null;
  token_mint: string | null;
  delivery_deadline: string | null;
  delivery_requirements: string | null;
  acceptance_conditions: string | null;
  missing_information: string[];
  is_complete: boolean;
  requires_user_confirmation: true;
}

export interface RiskIssue {
  code: string;
  severity: RiskLevel;
  field: string;
  message: string;
  source: "deterministic" | "ai";
}

export interface RiskAssessmentOutput {
  risk_score: number;
  risk_level: RiskLevel;
  identified_issues: RiskIssue[];
  explanation: string;
  recommended_actions: string[];
  disclaimer: string;
  ai_analysis_used: boolean;
}
