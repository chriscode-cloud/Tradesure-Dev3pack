use anchor_lang::prelude::*;

/// Codes 6000..=6021 and messages mirror `app/idl/tradesure.json` exactly.
#[error_code]
pub enum TradesureError {
    #[msg("A trade needs 1 to 3 milestones")]
    InvalidMilestoneCount,
    #[msg("Milestone amount must be greater than zero")]
    InvalidAmount,
    #[msg("Deadlines must be in the future and in ascending order")]
    InvalidDeadline,
    #[msg("Review window must be at least 60 seconds")]
    ReviewWindowTooShort,
    #[msg("Buyer and seller must be different wallets")]
    InvalidParties,
    #[msg("Title is longer than 64 bytes")]
    TitleTooLong,
    #[msg("Evidence link is longer than 100 bytes")]
    UriTooLong,
    #[msg("This action is not allowed in the trade's current status")]
    InvalidTradeStatus,
    #[msg("This action is not allowed in the milestone's current status")]
    InvalidMilestoneStatus,
    #[msg("Milestone index is out of range")]
    MilestoneOutOfRange,
    #[msg("The delivery deadline has passed")]
    DeadlinePassed,
    #[msg("The delivery deadline has not passed yet")]
    DeadlineNotReached,
    #[msg("The review window is still open")]
    ReviewWindowOpen,
    #[msg("The review window has closed")]
    ReviewWindowClosed,
    #[msg("This wallet is not allowed to perform this action")]
    Unauthorized,
    #[msg("Token account mint does not match the trade's mint")]
    WrongMint,
    #[msg("Arithmetic overflow")]
    MathOverflow,
    #[msg("The other party has not requested a cancellation")]
    CancelNotRequested,
    #[msg("The vault still holds funds")]
    VaultNotEmpty,
    #[msg("Display name must be 1 to 40 bytes")]
    InvalidProfileName,
    #[msg("Bio is longer than 160 bytes")]
    ProfileBioTooLong,
    #[msg("Avatar link is longer than 120 bytes")]
    ProfileAvatarTooLong,
}
