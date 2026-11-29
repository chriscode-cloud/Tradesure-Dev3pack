// Pure types shared by the client-side assistant, validator and the /new page. No runtime dependencies.

export type Severity = "error" | "warning" | "info";

export interface Flag {
  severity: Severity;
  /** Dotted path into the draft, e.g. "milestones[1].deadline" */
  field: string;
  message: string;
  source_quote?: string | null;
}

export interface DraftMilestone {
  description: string;
  amount: number | null;
  /** ISO 8601 */
  deadline: string | null;
}

export interface LineItem {
  description: string;
  quantity: number;
  unit_price: number;
  stated_total?: number | null;
}

export interface Draft {
  title: string;
  currency: string;
  total_amount: number | null;
  milestones: DraftMilestone[];
  review_window_hours: number | null;
  /** Always null after validation: the agent never fills the buyer wallet itself. */
  buyer_wallet: string | null;
  line_items?: LineItem[];
  flags: Flag[];
  assumptions: string[];
}

export interface AgentResponse {
  draft: Draft;
  /** A base58 address found verbatim in the user's input. Shown as a suggestion; the user must click to use it. */
  suggested_buyer_wallet: string | null;
  source: "basic-parser" | "gemini-backend";
}

export interface AgentContext {
  /** Client's current time, ms */
  nowMs: number;
  /** Client's Date#getTimezoneOffset() (minutes, UTC − local) */
  tzOffsetMin: number;
  timeZone?: string;
}
