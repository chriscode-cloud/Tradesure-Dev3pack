use anchor_lang::prelude::*;

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace)]
pub enum TradeStatus {
    Created,
    Funded,
    Completed,
    Cancelled,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace)]
pub enum MilestoneStatus {
    Pending,
    Delivered,
    Released,
    Refunded,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, InitSpace)]
pub struct MilestoneInput {
    pub amount: u64,
    pub deadline: i64,
    pub label: [u8; 32],
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, InitSpace)]
pub struct Milestone {
    pub amount: u64,
    pub deadline: i64,
    pub status: MilestoneStatus,
    pub delivered_at: i64,
    pub review_deadline: i64,
    pub evidence_hash: [u8; 32],
    /// Fixed 32-byte, zero-padded UTF-8 label from the client (`labelToBytes`).
    pub label: [u8; 32],
}

#[account]
#[derive(InitSpace)]
pub struct Trade {
    pub seller: Pubkey,
    pub buyer: Pubkey,
    pub mint: Pubkey,
    pub trade_id: u64,
    #[max_len(64)]
    pub title: String,
    pub total_amount: u64,
    pub review_window: i64,
    pub created_at: i64,
    pub funded_at: i64,
    pub status: TradeStatus,
    pub milestone_count: u8,
    pub milestones: [Milestone; 3],
    /// Non-default when one party has asked the other to accept a mutual cancel.
    pub cancel_requested_by: Pubkey,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct SellerStats {
    pub seller: Pubkey,
    pub trades_created: u32,
    pub trades_completed: u32,
    pub milestones_released: u32,
    pub milestones_on_time: u32,
    pub refunds: u32,
    pub volume_released: u64,
    pub bump: u8,
}

/// Public, self-published profile. PDA: ["profile", owner].
#[account]
#[derive(InitSpace)]
pub struct UserProfile {
    pub owner: Pubkey,
    #[max_len(40)]
    pub name: String,
    #[max_len(160)]
    pub bio: String,
    #[max_len(120)]
    pub avatar: String,
    pub created_at: i64,
    pub updated_at: i64,
    pub bump: u8,
}

// ------------------------------------------------------------------ events

#[event]
pub struct TradeCreated {
    pub trade: Pubkey,
    pub seller: Pubkey,
    pub buyer: Pubkey,
    pub total_amount: u64,
    pub timestamp: i64,
}

#[event]
pub struct TradeFunded {
    pub trade: Pubkey,
    pub buyer: Pubkey,
    pub amount: u64,
    pub timestamp: i64,
}

#[event]
pub struct TradeCancelled {
    pub trade: Pubkey,
    pub timestamp: i64,
}

#[event]
pub struct DeliverySubmitted {
    pub trade: Pubkey,
    pub index: u8,
    pub evidence_hash: [u8; 32],
    pub evidence_uri: String,
    pub timestamp: i64,
}

#[event]
pub struct MilestoneReleased {
    pub trade: Pubkey,
    pub index: u8,
    pub amount: u64,
    pub by_timeout: bool,
    pub timestamp: i64,
}

#[event]
pub struct MilestoneRefunded {
    pub trade: Pubkey,
    pub index: u8,
    pub amount: u64,
    pub timestamp: i64,
}

#[event]
pub struct CancelRequested {
    pub trade: Pubkey,
    pub by: Pubkey,
    pub timestamp: i64,
}

#[event]
pub struct TradeCompleted {
    pub trade: Pubkey,
    pub timestamp: i64,
}

#[event]
pub struct ProfileUpdated {
    pub owner: Pubkey,
    pub timestamp: i64,
}
