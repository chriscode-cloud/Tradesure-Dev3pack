use anchor_lang::prelude::*;
use anchor_spl::associated_token::AssociatedToken;
use anchor_spl::token_interface::{
    close_account, transfer_checked, CloseAccount, Mint, TokenAccount, TokenInterface,
    TransferChecked,
};

// Synced with target/deploy/tradesure-keypair.json via `anchor keys sync`.
// Replace with the real deployed program ID and rebuild if deploying with a
// different keypair.
declare_id!("J9Nx1JbAyiJQxbzdKqTHnDHFLgith2dqfYV72oSwioTT");

pub const MAX_MILESTONES: usize = 3;
pub const MIN_REVIEW_WINDOW: i64 = 60;
pub const MAX_TITLE_LEN: usize = 64;
pub const MAX_URI_LEN: usize = 100;
pub const BPS_DENOMINATOR: u16 = 10_000;

#[program]
pub mod tradesure {
    use super::*;

    // ---------------------------------------------------------------- create

    pub fn create_trade(
        ctx: Context<CreateTrade>,
        trade_id: u64,
        title: String,
        milestones: Vec<MilestoneInput>,
        review_window: i64,
    ) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;

        require!(
            title.as_bytes().len() <= MAX_TITLE_LEN,
            TradesureError::TitleTooLong
        );
        require!(
            review_window >= MIN_REVIEW_WINDOW,
            TradesureError::ReviewWindowTooShort
        );

        let count = milestones.len();
        require!(
            count > 0 && count <= MAX_MILESTONES,
            TradesureError::InvalidMilestoneCount
        );

        let seller = ctx.accounts.seller.key();
        let buyer = ctx.accounts.buyer.key();
        let arbitrator = ctx.accounts.arbitrator.key();
        require!(
            seller != buyer && seller != arbitrator && buyer != arbitrator,
            TradesureError::InvalidParties
        );

        let mut total_amount: u64 = 0;
        let mut previous_deadline: i64 = 0;
        let mut stored: [Milestone; MAX_MILESTONES] = std::array::from_fn(|_| Milestone {
            amount: 0,
            deadline: 0,
            status: MilestoneStatus::Pending,
            delivered_at: 0,
            review_deadline: 0,
            evidence_hash: [0; 32],
            seller_bps: 0,
            label: [0; 32],
        });

        for (i, input) in milestones.iter().enumerate() {
            require!(input.amount > 0, TradesureError::InvalidAmount);
            total_amount = total_amount
                .checked_add(input.amount)
                .ok_or(TradesureError::MathOverflow)?;
            require!(
                input.deadline > now && input.deadline > previous_deadline,
                TradesureError::InvalidDeadline
            );
            previous_deadline = input.deadline;

            stored[i] = Milestone {
                amount: input.amount,
                deadline: input.deadline,
                status: MilestoneStatus::Pending,
                delivered_at: 0,
                review_deadline: 0,
                evidence_hash: [0; 32],
                seller_bps: 0,
                label: input.label,
            };
        }

        {
            let trade = &mut ctx.accounts.trade;
            trade.seller = seller;
            trade.buyer = buyer;
            trade.arbitrator = arbitrator;
            trade.mint = ctx.accounts.mint.key();
            trade.trade_id = trade_id;
            trade.title = title;
            trade.total_amount = total_amount;
            trade.review_window = review_window;
            trade.created_at = now;
            trade.funded_at = 0;
            trade.status = TradeStatus::Created;
            trade.milestone_count = count as u8;
            trade.milestones = stored;
            trade.cancel_requested_by = Pubkey::default();
            trade.bump = ctx.bumps.trade;
        }
        {
            let stats = &mut ctx.accounts.seller_stats;
            require!(
                stats.seller == Pubkey::default() || stats.seller == seller,
                TradesureError::Unauthorized
            );
            if stats.seller == Pubkey::default() {
                stats.seller = seller;
                stats.bump = ctx.bumps.seller_stats;
            }
            stats.trades_created = stats
                .trades_created
                .checked_add(1)
                .ok_or(TradesureError::MathOverflow)?;
        }

        // The vault ATA is created by the `associated_token::init` constraint
        // in CreateTrade, so both SPL Token and Token-2022 mints are supported.
        emit!(TradeCreated {
            trade: ctx.accounts.trade.key(),
            seller,
            buyer,
            total_amount,
            timestamp: now,
        });
        Ok(())
    }

    // ------------------------------------------------------------------ fund

    pub fn fund_trade(ctx: Context<FundTrade>) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let trade = &mut ctx.accounts.trade;
        require!(
            trade.status == TradeStatus::Created,
            TradesureError::InvalidTradeStatus
        );
        require!(
            now < trade.milestones[0].deadline,
            TradesureError::DeadlinePassed
        );

        let amount = trade.total_amount;
        transfer_checked(
            CpiContext::new(
                ctx.accounts.token_program.to_account_info(),
                TransferChecked {
                    from: ctx.accounts.buyer_token.to_account_info(),
                    mint: ctx.accounts.mint.to_account_info(),
                    to: ctx.accounts.vault.to_account_info(),
                    authority: ctx.accounts.buyer.to_account_info(),
                },
            ),
            amount,
            ctx.accounts.mint.decimals,
        )?;

        trade.funded_at = now;
        trade.status = TradeStatus::Funded;
        emit!(TradeFunded {
            trade: trade.key(),
            buyer: ctx.accounts.buyer.key(),
            amount,
            timestamp: now,
        });
        Ok(())
    }

    // ---------------------------------------------------------------- cancel

    pub fn cancel_trade(ctx: Context<CancelTrade>) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let authority = ctx.accounts.trade.to_account_info();
        let trade = &mut ctx.accounts.trade;
        require!(
            trade.status == TradeStatus::Created,
            TradesureError::InvalidTradeStatus
        );
        require!(
            ctx.accounts.vault.amount == 0,
            TradesureError::VaultNotEmpty
        );

        let trade_key = trade.key();
        let seller = trade.seller;
        let trade_id_bytes = trade.trade_id.to_le_bytes();
        let bump = [trade.bump];
        let seeds: &[&[&[u8]]] = &[&[
            b"trade",
            seller.as_ref(),
            trade_id_bytes.as_ref(),
            bump.as_ref(),
        ]];

        trade.status = TradeStatus::Cancelled;
        emit!(TradeCancelled {
            trade: trade_key,
            timestamp: now,
        });

        close_vault(
            ctx.accounts.vault.to_account_info(),
            ctx.accounts.seller.to_account_info(),
            authority,
            ctx.accounts.token_program.to_account_info(),
            seeds,
        )
    }

    // -------------------------------------------------------------- delivery

    pub fn submit_delivery(
        ctx: Context<SubmitDelivery>,
        index: u8,
        evidence_hash: [u8; 32],
        evidence_uri: String,
    ) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        require!(
            evidence_uri.as_bytes().len() <= MAX_URI_LEN,
            TradesureError::UriTooLong
        );

        let trade = &mut ctx.accounts.trade;
        require!(
            trade.status == TradeStatus::Funded,
            TradesureError::InvalidTradeStatus
        );
        let i = milestone_index(trade, index)?;
        require!(
            trade.milestones[i].status == MilestoneStatus::Pending,
            TradesureError::InvalidMilestoneStatus
        );
        require!(
            now <= trade.milestones[i].deadline,
            TradesureError::DeadlinePassed
        );

        let review_deadline = now
            .checked_add(trade.review_window)
            .ok_or(TradesureError::MathOverflow)?;
        let milestone = &mut trade.milestones[i];
        milestone.status = MilestoneStatus::Delivered;
        milestone.delivered_at = now;
        milestone.review_deadline = review_deadline;
        milestone.evidence_hash = evidence_hash;

        emit!(DeliverySubmitted {
            trade: trade.key(),
            index,
            evidence_hash,
            evidence_uri,
            timestamp: now,
        });
        Ok(())
    }

    // -------------------------------------------------------------- approval

    pub fn approve_milestone(ctx: Context<ApproveMilestone>, index: u8) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let authority = ctx.accounts.trade.to_account_info();
        let trade = &mut ctx.accounts.trade;
        require!(
            trade.status == TradeStatus::Funded,
            TradesureError::InvalidTradeStatus
        );
        let i = milestone_index(trade, index)?;
        require!(
            trade.milestones[i].status == MilestoneStatus::Delivered,
            TradesureError::InvalidMilestoneStatus
        );

        let seller = trade.seller;
        let trade_id_bytes = trade.trade_id.to_le_bytes();
        let bump = [trade.bump];
        let seeds: &[&[&[u8]]] = &[&[
            b"trade",
            seller.as_ref(),
            trade_id_bytes.as_ref(),
            bump.as_ref(),
        ]];
        let trade_key = trade.key();
        let amount = trade.milestones[i].amount;

        pay_from_vault(
            ctx.accounts.vault.to_account_info(),
            ctx.accounts.mint.to_account_info(),
            ctx.accounts.seller_token.to_account_info(),
            authority,
            ctx.accounts.token_program.to_account_info(),
            amount,
            ctx.accounts.mint.decimals,
            seeds,
        )?;

        trade.milestones[i].status = MilestoneStatus::Released;
        note_on_time(&trade.milestones[i], &mut ctx.accounts.seller_stats)?;
        incr_u32(&mut ctx.accounts.seller_stats.milestones_released)?;
        incr_u64(&mut ctx.accounts.seller_stats.volume_released, amount)?;

        emit!(MilestoneReleased {
            trade: trade_key,
            index,
            amount,
            by_timeout: false,
            timestamp: now,
        });
        maybe_complete(trade, &mut ctx.accounts.seller_stats, now)
    }

    // --------------------------------------------------------------- timeout

    pub fn claim_after_timeout(ctx: Context<ClaimAfterTimeout>, index: u8) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let authority = ctx.accounts.trade.to_account_info();
        let trade = &mut ctx.accounts.trade;
        require!(
            trade.status == TradeStatus::Funded,
            TradesureError::InvalidTradeStatus
        );
        let i = milestone_index(trade, index)?;
        require!(
            trade.milestones[i].status == MilestoneStatus::Delivered,
            TradesureError::InvalidMilestoneStatus
        );
        require!(
            now > trade.milestones[i].review_deadline,
            TradesureError::ReviewWindowOpen
        );

        let seller = trade.seller;
        let trade_id_bytes = trade.trade_id.to_le_bytes();
        let bump = [trade.bump];
        let seeds: &[&[&[u8]]] = &[&[
            b"trade",
            seller.as_ref(),
            trade_id_bytes.as_ref(),
            bump.as_ref(),
        ]];
        let trade_key = trade.key();
        let amount = trade.milestones[i].amount;

        pay_from_vault(
            ctx.accounts.vault.to_account_info(),
            ctx.accounts.mint.to_account_info(),
            ctx.accounts.seller_token.to_account_info(),
            authority,
            ctx.accounts.token_program.to_account_info(),
            amount,
            ctx.accounts.mint.decimals,
            seeds,
        )?;

        trade.milestones[i].status = MilestoneStatus::Released;
        note_on_time(&trade.milestones[i], &mut ctx.accounts.seller_stats)?;
        incr_u32(&mut ctx.accounts.seller_stats.milestones_released)?;
        incr_u64(&mut ctx.accounts.seller_stats.volume_released, amount)?;

        emit!(MilestoneReleased {
            trade: trade_key,
            index,
            amount,
            by_timeout: true,
            timestamp: now,
        });
        maybe_complete(trade, &mut ctx.accounts.seller_stats, now)
    }

    // ---------------------------------------------------------------- refund

    pub fn refund_after_deadline(ctx: Context<RefundAfterDeadline>, index: u8) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let authority = ctx.accounts.trade.to_account_info();
        let trade = &mut ctx.accounts.trade;
        require!(
            trade.status == TradeStatus::Funded,
            TradesureError::InvalidTradeStatus
        );
        let i = milestone_index(trade, index)?;
        require!(
            trade.milestones[i].status == MilestoneStatus::Pending,
            TradesureError::InvalidMilestoneStatus
        );
        require!(
            now > trade.milestones[i].deadline,
            TradesureError::DeadlineNotReached
        );

        let seller = trade.seller;
        let trade_id_bytes = trade.trade_id.to_le_bytes();
        let bump = [trade.bump];
        let seeds: &[&[&[u8]]] = &[&[
            b"trade",
            seller.as_ref(),
            trade_id_bytes.as_ref(),
            bump.as_ref(),
        ]];
        let trade_key = trade.key();
        let amount = trade.milestones[i].amount;

        pay_from_vault(
            ctx.accounts.vault.to_account_info(),
            ctx.accounts.mint.to_account_info(),
            ctx.accounts.buyer_token.to_account_info(),
            authority,
            ctx.accounts.token_program.to_account_info(),
            amount,
            ctx.accounts.mint.decimals,
            seeds,
        )?;

        trade.milestones[i].status = MilestoneStatus::Refunded;
        incr_u32(&mut ctx.accounts.seller_stats.refunds)?;

        emit!(MilestoneRefunded {
            trade: trade_key,
            index,
            amount,
            timestamp: now,
        });
        maybe_complete(trade, &mut ctx.accounts.seller_stats, now)
    }

    // --------------------------------------------------------------- dispute

    pub fn raise_dispute(ctx: Context<RaiseDispute>, index: u8) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let trade = &mut ctx.accounts.trade;
        require!(
            trade.status == TradeStatus::Funded,
            TradesureError::InvalidTradeStatus
        );
        let i = milestone_index(trade, index)?;
        require!(
            trade.milestones[i].status == MilestoneStatus::Delivered,
            TradesureError::InvalidMilestoneStatus
        );
        require!(
            now <= trade.milestones[i].review_deadline,
            TradesureError::ReviewWindowClosed
        );

        trade.milestones[i].status = MilestoneStatus::Disputed;
        incr_u32(&mut ctx.accounts.seller_stats.disputes)?;

        emit!(DisputeRaised {
            trade: trade.key(),
            index,
            timestamp: now,
        });
        Ok(())
    }

    // -------------------------------------------------------------- resolve

    pub fn resolve_dispute(ctx: Context<ResolveDispute>, index: u8, seller_bps: u16) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        require!(seller_bps <= BPS_DENOMINATOR, TradesureError::InvalidSplit);

        let authority = ctx.accounts.trade.to_account_info();
        let vault = ctx.accounts.vault.to_account_info();
        let mint = ctx.accounts.mint.to_account_info();
        let token_program = ctx.accounts.token_program.to_account_info();
        let decimals = ctx.accounts.mint.decimals;

        let trade = &mut ctx.accounts.trade;
        require!(
            trade.status == TradeStatus::Funded,
            TradesureError::InvalidTradeStatus
        );
        let i = milestone_index(trade, index)?;
        require!(
            trade.milestones[i].status == MilestoneStatus::Disputed,
            TradesureError::InvalidMilestoneStatus
        );

        let amount = trade.milestones[i].amount;
        let to_seller = u64::try_from(
            (amount as u128)
                .checked_mul(seller_bps as u128)
                .ok_or(TradesureError::MathOverflow)?
                .checked_div(BPS_DENOMINATOR as u128)
                .ok_or(TradesureError::MathOverflow)?,
        )
        .map_err(|_| TradesureError::MathOverflow)?;
        let to_buyer = amount
            .checked_sub(to_seller)
            .ok_or(TradesureError::MathOverflow)?;

        let seller = trade.seller;
        let trade_id_bytes = trade.trade_id.to_le_bytes();
        let bump = [trade.bump];
        let seeds: &[&[&[u8]]] = &[&[
            b"trade",
            seller.as_ref(),
            trade_id_bytes.as_ref(),
            bump.as_ref(),
        ]];
        let trade_key = trade.key();

        pay_from_vault(
            vault.clone(),
            mint.clone(),
            ctx.accounts.seller_token.to_account_info(),
            authority.clone(),
            token_program.clone(),
            to_seller,
            decimals,
            seeds,
        )?;
        pay_from_vault(
            vault,
            mint,
            ctx.accounts.buyer_token.to_account_info(),
            authority,
            token_program,
            to_buyer,
            decimals,
            seeds,
        )?;

        trade.milestones[i].status = MilestoneStatus::Resolved;
        trade.milestones[i].seller_bps = seller_bps;
        note_on_time(&trade.milestones[i], &mut ctx.accounts.seller_stats)?;
        if to_seller > 0 {
            incr_u32(&mut ctx.accounts.seller_stats.milestones_released)?;
            incr_u64(&mut ctx.accounts.seller_stats.volume_released, to_seller)?;
        }

        emit!(DisputeResolved {
            trade: trade_key,
            index,
            seller_bps,
            to_seller,
            to_buyer,
            timestamp: now,
        });
        maybe_complete(trade, &mut ctx.accounts.seller_stats, now)
    }

    // --------------------------------------------------- two-step mutual cancel

    pub fn request_cancel(ctx: Context<RequestCancel>) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let party = ctx.accounts.party.key();
        let trade = &mut ctx.accounts.trade;
        require!(
            trade.status == TradeStatus::Funded,
            TradesureError::InvalidTradeStatus
        );
        require!(
            no_active_milestones(trade),
            TradesureError::InvalidTradeStatus
        );
        require!(
            party == trade.seller || party == trade.buyer,
            TradesureError::Unauthorized
        );
        require!(
            trade.cancel_requested_by == Pubkey::default() || trade.cancel_requested_by == party,
            TradesureError::InvalidTradeStatus
        );
        trade.cancel_requested_by = party;
        emit!(CancelRequested {
            trade: trade.key(),
            by: party,
            timestamp: now,
        });
        Ok(())
    }

    pub fn accept_cancel(ctx: Context<AcceptCancel>) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let party = ctx.accounts.party.key();
        let authority = ctx.accounts.trade.to_account_info();
        let vault = ctx.accounts.vault.to_account_info();
        let mint = ctx.accounts.mint.to_account_info();
        let buyer_token = ctx.accounts.buyer_token.to_account_info();
        let token_program = ctx.accounts.token_program.to_account_info();
        let decimals = ctx.accounts.mint.decimals;

        let trade = &mut ctx.accounts.trade;
        require!(
            trade.status == TradeStatus::Funded,
            TradesureError::InvalidTradeStatus
        );
        require!(
            no_active_milestones(trade),
            TradesureError::InvalidTradeStatus
        );
        require!(
            party == trade.seller || party == trade.buyer,
            TradesureError::Unauthorized
        );
        require!(
            trade.cancel_requested_by != Pubkey::default(),
            TradesureError::CancelNotRequested
        );
        require!(
            party != trade.cancel_requested_by,
            TradesureError::Unauthorized
        );

        refund_all_pending(
            trade,
            &mut ctx.accounts.seller_stats,
            vault,
            mint,
            buyer_token,
            authority,
            token_program,
            decimals,
            now,
        )?;

        trade.cancel_requested_by = Pubkey::default();
        trade.status = TradeStatus::Cancelled;
        emit!(TradeCancelled {
            trade: trade.key(),
            timestamp: now,
        });
        Ok(())
    }

    // Atomic, two-signer variant from spec section 4.2. Not present in the
    // hand-written IDL (which uses request_cancel + accept_cancel instead);
    // kept so the on-chain program also exposes the specified instruction.
    pub fn mutual_cancel(ctx: Context<MutualCancel>) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let authority = ctx.accounts.trade.to_account_info();
        let vault = ctx.accounts.vault.to_account_info();
        let mint = ctx.accounts.mint.to_account_info();
        let buyer_token = ctx.accounts.buyer_token.to_account_info();
        let token_program = ctx.accounts.token_program.to_account_info();
        let decimals = ctx.accounts.mint.decimals;

        let trade = &mut ctx.accounts.trade;
        require!(
            trade.status == TradeStatus::Funded,
            TradesureError::InvalidTradeStatus
        );
        require!(
            no_active_milestones(trade),
            TradesureError::InvalidTradeStatus
        );

        refund_all_pending(
            trade,
            &mut ctx.accounts.seller_stats,
            vault,
            mint,
            buyer_token,
            authority,
            token_program,
            decimals,
            now,
        )?;

        trade.cancel_requested_by = Pubkey::default();
        trade.status = TradeStatus::Cancelled;
        emit!(TradeCancelled {
            trade: trade.key(),
            timestamp: now,
        });
        Ok(())
    }

    // ------------------------------------------------------------------ close

    pub fn close_trade(ctx: Context<CloseTrade>) -> Result<()> {
        let trade = &ctx.accounts.trade;
        require!(
            trade.status == TradeStatus::Completed,
            TradesureError::InvalidTradeStatus
        );
        require!(
            ctx.accounts.vault.amount == 0,
            TradesureError::VaultNotEmpty
        );

        let seller = trade.seller;
        let trade_id_bytes = trade.trade_id.to_le_bytes();
        let bump = [trade.bump];
        let seeds: &[&[&[u8]]] = &[&[
            b"trade",
            seller.as_ref(),
            trade_id_bytes.as_ref(),
            bump.as_ref(),
        ]];

        close_vault(
            ctx.accounts.vault.to_account_info(),
            ctx.accounts.seller.to_account_info(),
            ctx.accounts.trade.to_account_info(),
            ctx.accounts.token_program.to_account_info(),
            seeds,
        )
    }
}

// ---------------------------------------------------------------- utilities

fn milestone_index(trade: &Trade, index: u8) -> Result<usize> {
    let i = index as usize;
    require!(
        i < trade.milestone_count as usize,
        TradesureError::MilestoneOutOfRange
    );
    Ok(i)
}

fn is_settled(status: &MilestoneStatus) -> bool {
    matches!(
        status,
        MilestoneStatus::Released | MilestoneStatus::Refunded | MilestoneStatus::Resolved
    )
}

/// Cancellation is allowed when no milestone is `Delivered` or `Disputed`;
/// already settled milestones are left alone and only pending ones are refunded.
fn no_active_milestones(trade: &Trade) -> bool {
    (0..trade.milestone_count as usize).all(|i| {
        !matches!(
            trade.milestones[i].status,
            MilestoneStatus::Delivered | MilestoneStatus::Disputed
        )
    })
}

fn incr_u32(value: &mut u32) -> Result<()> {
    *value = value.checked_add(1).ok_or(TradesureError::MathOverflow)?;
    Ok(())
}

fn incr_u64(value: &mut u64, amount: u64) -> Result<()> {
    *value = value
        .checked_add(amount)
        .ok_or(TradesureError::MathOverflow)?;
    Ok(())
}

/// Deliveries are only accepted while `now <= deadline`, so a delivered
/// milestone was necessarily on time.
fn note_on_time(milestone: &Milestone, stats: &mut Account<SellerStats>) -> Result<()> {
    if milestone.delivered_at > 0 && milestone.delivered_at <= milestone.deadline {
        incr_u32(&mut stats.milestones_on_time)?;
    }
    Ok(())
}

fn maybe_complete(
    trade: &mut Account<Trade>,
    stats: &mut Account<SellerStats>,
    timestamp: i64,
) -> Result<()> {
    let trade_key = trade.key();
    let settled =
        (0..trade.milestone_count as usize).all(|i| is_settled(&trade.milestones[i].status));
    if trade.status == TradeStatus::Funded && settled {
        trade.status = TradeStatus::Completed;
        incr_u32(&mut stats.trades_completed)?;
        emit!(TradeCompleted {
            trade: trade_key,
            timestamp,
        });
    }
    Ok(())
}

fn pay_from_vault<'info>(
    vault: AccountInfo<'info>,
    mint: AccountInfo<'info>,
    to: AccountInfo<'info>,
    authority: AccountInfo<'info>,
    token_program: AccountInfo<'info>,
    amount: u64,
    decimals: u8,
    signer_seeds: &[&[&[u8]]],
) -> Result<()> {
    if amount == 0 {
        return Ok(());
    }
    transfer_checked(
        CpiContext::new_with_signer(
            token_program,
            TransferChecked {
                from: vault,
                mint,
                to,
                authority,
            },
            signer_seeds,
        ),
        amount,
        decimals,
    )
}

fn close_vault<'info>(
    vault: AccountInfo<'info>,
    destination: AccountInfo<'info>,
    authority: AccountInfo<'info>,
    token_program: AccountInfo<'info>,
    signer_seeds: &[&[&[u8]]],
) -> Result<()> {
    close_account(CpiContext::new_with_signer(
        token_program,
        CloseAccount {
            account: vault,
            destination,
            authority,
        },
        signer_seeds,
    ))
}

/// Refund every still-pending milestone in one transfer and return the total.
#[allow(clippy::too_many_arguments)]
fn refund_all_pending<'info>(
    trade: &mut Account<Trade>,
    stats: &mut Account<SellerStats>,
    vault: AccountInfo<'info>,
    mint: AccountInfo<'info>,
    buyer_token: AccountInfo<'info>,
    authority: AccountInfo<'info>,
    token_program: AccountInfo<'info>,
    decimals: u8,
    timestamp: i64,
) -> Result<()> {
    let seller = trade.seller;
    let trade_id_bytes = trade.trade_id.to_le_bytes();
    let bump = [trade.bump];
    let seeds: &[&[&[u8]]] = &[&[
        b"trade",
        seller.as_ref(),
        trade_id_bytes.as_ref(),
        bump.as_ref(),
    ]];
    let trade_key = trade.key();

    let mut total: u64 = 0;
    for i in 0..trade.milestone_count as usize {
        if trade.milestones[i].status == MilestoneStatus::Pending {
            total = total
                .checked_add(trade.milestones[i].amount)
                .ok_or(TradesureError::MathOverflow)?;
        }
    }
    pay_from_vault(
        vault,
        mint,
        buyer_token,
        authority,
        token_program,
        total,
        decimals,
        seeds,
    )?;

    for i in 0..trade.milestone_count as usize {
        if trade.milestones[i].status == MilestoneStatus::Pending {
            let amount = trade.milestones[i].amount;
            trade.milestones[i].status = MilestoneStatus::Refunded;
            incr_u32(&mut stats.refunds)?;
            emit!(MilestoneRefunded {
                trade: trade_key,
                index: i as u8,
                amount,
                timestamp,
            });
        }
    }
    Ok(())
}

// ------------------------------------------------------------------- state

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
    Disputed,
    Released,
    Refunded,
    Resolved,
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
    pub seller_bps: u16,
    /// Fixed 32-byte, zero-padded UTF-8 label from the client (`labelToBytes`).
    pub label: [u8; 32],
}

#[account]
#[derive(InitSpace)]
pub struct Trade {
    pub seller: Pubkey,
    pub buyer: Pubkey,
    pub arbitrator: Pubkey,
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
    pub disputes: u32,
    pub volume_released: u64,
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
pub struct DisputeRaised {
    pub trade: Pubkey,
    pub index: u8,
    pub timestamp: i64,
}

#[event]
pub struct DisputeResolved {
    pub trade: Pubkey,
    pub index: u8,
    pub seller_bps: u16,
    pub to_seller: u64,
    pub to_buyer: u64,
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

// ------------------------------------------------------------------ errors

/// Codes 6000..=6019 and messages mirror `app/idl/tradesure.json` exactly.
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
    #[msg("Buyer, seller and arbitrator must all be different wallets")]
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
    #[msg("Seller share must be between 0 and 10000 basis points")]
    InvalidSplit,
    #[msg("Token account mint does not match the trade's mint")]
    WrongMint,
    #[msg("Arithmetic overflow")]
    MathOverflow,
    #[msg("The other party has not requested a cancellation")]
    CancelNotRequested,
    #[msg("The vault still holds funds")]
    VaultNotEmpty,
}

// ----------------------------------------------------------- account contexts

#[derive(Accounts)]
#[instruction(trade_id: u64)]
pub struct CreateTrade<'info> {
    #[account(mut)]
    pub seller: Signer<'info>,
    /// CHECK: only the pubkey is stored; no data is read from this account.
    pub buyer: UncheckedAccount<'info>,
    /// CHECK: only the pubkey is stored; no data is read from this account.
    pub arbitrator: UncheckedAccount<'info>,
    #[account(constraint = mint.to_account_info().owner == &token_program.key() @ TradesureError::Unauthorized)]
    pub mint: InterfaceAccount<'info, Mint>,
    #[account(
        init,
        payer = seller,
        space = 8 + Trade::INIT_SPACE,
        seeds = [b"trade", seller.key().as_ref(), &trade_id.to_le_bytes()],
        bump
    )]
    pub trade: Account<'info, Trade>,
    #[account(
        init,
        payer = seller,
        associated_token::mint = mint,
        associated_token::authority = trade,
        associated_token::token_program = token_program
    )]
    pub vault: InterfaceAccount<'info, TokenAccount>,
    #[account(
        init_if_needed,
        payer = seller,
        space = 8 + SellerStats::INIT_SPACE,
        seeds = [b"stats", seller.key().as_ref()],
        bump
    )]
    pub seller_stats: Account<'info, SellerStats>,
    pub token_program: Interface<'info, TokenInterface>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct FundTrade<'info> {
    #[account(mut)]
    pub buyer: Signer<'info>,
    #[account(
        mut,
        has_one = buyer,
        seeds = [b"trade", trade.seller.as_ref(), &trade.trade_id.to_le_bytes()],
        bump = trade.bump
    )]
    pub trade: Account<'info, Trade>,
    #[account(
        constraint = mint.key() == trade.mint @ TradesureError::WrongMint,
        constraint = mint.to_account_info().owner == &token_program.key() @ TradesureError::Unauthorized
    )]
    pub mint: InterfaceAccount<'info, Mint>,
    #[account(
        mut,
        constraint = buyer_token.owner == buyer.key() @ TradesureError::Unauthorized,
        constraint = buyer_token.mint == trade.mint @ TradesureError::WrongMint,
        constraint = buyer_token.to_account_info().owner == &token_program.key() @ TradesureError::Unauthorized
    )]
    pub buyer_token: InterfaceAccount<'info, TokenAccount>,
    #[account(
        mut,
        constraint = vault.owner == trade.key() @ TradesureError::Unauthorized,
        constraint = vault.mint == trade.mint @ TradesureError::WrongMint,
        constraint = vault.to_account_info().owner == &token_program.key() @ TradesureError::Unauthorized
    )]
    pub vault: InterfaceAccount<'info, TokenAccount>,
    pub token_program: Interface<'info, TokenInterface>,
}

#[derive(Accounts)]
pub struct CancelTrade<'info> {
    #[account(mut)]
    pub seller: Signer<'info>,
    #[account(
        mut,
        has_one = seller,
        close = seller,
        seeds = [b"trade", trade.seller.as_ref(), &trade.trade_id.to_le_bytes()],
        bump = trade.bump
    )]
    pub trade: Account<'info, Trade>,
    #[account(
        constraint = mint.key() == trade.mint @ TradesureError::WrongMint,
        constraint = mint.to_account_info().owner == &token_program.key() @ TradesureError::Unauthorized
    )]
    pub mint: InterfaceAccount<'info, Mint>,
    #[account(
        mut,
        constraint = vault.owner == trade.key() @ TradesureError::Unauthorized,
        constraint = vault.mint == trade.mint @ TradesureError::WrongMint,
        constraint = vault.to_account_info().owner == &token_program.key() @ TradesureError::Unauthorized
    )]
    pub vault: InterfaceAccount<'info, TokenAccount>,
    pub token_program: Interface<'info, TokenInterface>,
}

#[derive(Accounts)]
pub struct SubmitDelivery<'info> {
    pub seller: Signer<'info>,
    #[account(
        mut,
        has_one = seller,
        seeds = [b"trade", trade.seller.as_ref(), &trade.trade_id.to_le_bytes()],
        bump = trade.bump
    )]
    pub trade: Account<'info, Trade>,
}

#[derive(Accounts)]
pub struct ApproveMilestone<'info> {
    #[account(mut)]
    pub buyer: Signer<'info>,
    #[account(
        mut,
        has_one = buyer,
        seeds = [b"trade", trade.seller.as_ref(), &trade.trade_id.to_le_bytes()],
        bump = trade.bump
    )]
    pub trade: Account<'info, Trade>,
    #[account(
        mut,
        seeds = [b"stats", trade.seller.as_ref()],
        bump = seller_stats.bump
    )]
    pub seller_stats: Account<'info, SellerStats>,
    #[account(
        constraint = mint.key() == trade.mint @ TradesureError::WrongMint,
        constraint = mint.to_account_info().owner == &token_program.key() @ TradesureError::Unauthorized
    )]
    pub mint: InterfaceAccount<'info, Mint>,
    #[account(
        mut,
        constraint = vault.owner == trade.key() @ TradesureError::Unauthorized,
        constraint = vault.mint == trade.mint @ TradesureError::WrongMint,
        constraint = vault.to_account_info().owner == &token_program.key() @ TradesureError::Unauthorized
    )]
    pub vault: InterfaceAccount<'info, TokenAccount>,
    #[account(
        mut,
        constraint = seller_token.owner == trade.seller @ TradesureError::Unauthorized,
        constraint = seller_token.mint == trade.mint @ TradesureError::WrongMint,
        constraint = seller_token.to_account_info().owner == &token_program.key() @ TradesureError::Unauthorized
    )]
    pub seller_token: InterfaceAccount<'info, TokenAccount>,
    pub token_program: Interface<'info, TokenInterface>,
}

#[derive(Accounts)]
pub struct ClaimAfterTimeout<'info> {
    #[account(mut)]
    pub seller: Signer<'info>,
    #[account(
        mut,
        has_one = seller,
        seeds = [b"trade", trade.seller.as_ref(), &trade.trade_id.to_le_bytes()],
        bump = trade.bump
    )]
    pub trade: Account<'info, Trade>,
    #[account(
        mut,
        seeds = [b"stats", trade.seller.as_ref()],
        bump = seller_stats.bump
    )]
    pub seller_stats: Account<'info, SellerStats>,
    #[account(
        constraint = mint.key() == trade.mint @ TradesureError::WrongMint,
        constraint = mint.to_account_info().owner == &token_program.key() @ TradesureError::Unauthorized
    )]
    pub mint: InterfaceAccount<'info, Mint>,
    #[account(
        mut,
        constraint = vault.owner == trade.key() @ TradesureError::Unauthorized,
        constraint = vault.mint == trade.mint @ TradesureError::WrongMint,
        constraint = vault.to_account_info().owner == &token_program.key() @ TradesureError::Unauthorized
    )]
    pub vault: InterfaceAccount<'info, TokenAccount>,
    #[account(
        mut,
        constraint = seller_token.owner == seller.key() @ TradesureError::Unauthorized,
        constraint = seller_token.mint == trade.mint @ TradesureError::WrongMint,
        constraint = seller_token.to_account_info().owner == &token_program.key() @ TradesureError::Unauthorized
    )]
    pub seller_token: InterfaceAccount<'info, TokenAccount>,
    pub token_program: Interface<'info, TokenInterface>,
}

#[derive(Accounts)]
pub struct RefundAfterDeadline<'info> {
    #[account(mut)]
    pub buyer: Signer<'info>,
    #[account(
        mut,
        has_one = buyer,
        seeds = [b"trade", trade.seller.as_ref(), &trade.trade_id.to_le_bytes()],
        bump = trade.bump
    )]
    pub trade: Account<'info, Trade>,
    #[account(
        mut,
        seeds = [b"stats", trade.seller.as_ref()],
        bump = seller_stats.bump
    )]
    pub seller_stats: Account<'info, SellerStats>,
    #[account(
        constraint = mint.key() == trade.mint @ TradesureError::WrongMint,
        constraint = mint.to_account_info().owner == &token_program.key() @ TradesureError::Unauthorized
    )]
    pub mint: InterfaceAccount<'info, Mint>,
    #[account(
        mut,
        constraint = vault.owner == trade.key() @ TradesureError::Unauthorized,
        constraint = vault.mint == trade.mint @ TradesureError::WrongMint,
        constraint = vault.to_account_info().owner == &token_program.key() @ TradesureError::Unauthorized
    )]
    pub vault: InterfaceAccount<'info, TokenAccount>,
    #[account(
        mut,
        constraint = buyer_token.owner == buyer.key() @ TradesureError::Unauthorized,
        constraint = buyer_token.mint == trade.mint @ TradesureError::WrongMint,
        constraint = buyer_token.to_account_info().owner == &token_program.key() @ TradesureError::Unauthorized
    )]
    pub buyer_token: InterfaceAccount<'info, TokenAccount>,
    pub token_program: Interface<'info, TokenInterface>,
}

#[derive(Accounts)]
pub struct RaiseDispute<'info> {
    pub buyer: Signer<'info>,
    #[account(
        mut,
        has_one = buyer,
        seeds = [b"trade", trade.seller.as_ref(), &trade.trade_id.to_le_bytes()],
        bump = trade.bump
    )]
    pub trade: Account<'info, Trade>,
    #[account(
        mut,
        seeds = [b"stats", trade.seller.as_ref()],
        bump = seller_stats.bump
    )]
    pub seller_stats: Account<'info, SellerStats>,
}

#[derive(Accounts)]
pub struct ResolveDispute<'info> {
    #[account(mut)]
    pub arbitrator: Signer<'info>,
    #[account(
        mut,
        has_one = arbitrator,
        seeds = [b"trade", trade.seller.as_ref(), &trade.trade_id.to_le_bytes()],
        bump = trade.bump
    )]
    pub trade: Account<'info, Trade>,
    #[account(
        mut,
        seeds = [b"stats", trade.seller.as_ref()],
        bump = seller_stats.bump
    )]
    pub seller_stats: Account<'info, SellerStats>,
    #[account(
        constraint = mint.key() == trade.mint @ TradesureError::WrongMint,
        constraint = mint.to_account_info().owner == &token_program.key() @ TradesureError::Unauthorized
    )]
    pub mint: InterfaceAccount<'info, Mint>,
    #[account(
        mut,
        constraint = vault.owner == trade.key() @ TradesureError::Unauthorized,
        constraint = vault.mint == trade.mint @ TradesureError::WrongMint,
        constraint = vault.to_account_info().owner == &token_program.key() @ TradesureError::Unauthorized
    )]
    pub vault: InterfaceAccount<'info, TokenAccount>,
    #[account(
        mut,
        constraint = seller_token.owner == trade.seller @ TradesureError::Unauthorized,
        constraint = seller_token.mint == trade.mint @ TradesureError::WrongMint,
        constraint = seller_token.to_account_info().owner == &token_program.key() @ TradesureError::Unauthorized
    )]
    pub seller_token: InterfaceAccount<'info, TokenAccount>,
    #[account(
        mut,
        constraint = buyer_token.owner == trade.buyer @ TradesureError::Unauthorized,
        constraint = buyer_token.mint == trade.mint @ TradesureError::WrongMint,
        constraint = buyer_token.to_account_info().owner == &token_program.key() @ TradesureError::Unauthorized
    )]
    pub buyer_token: InterfaceAccount<'info, TokenAccount>,
    pub token_program: Interface<'info, TokenInterface>,
}

#[derive(Accounts)]
pub struct RequestCancel<'info> {
    pub party: Signer<'info>,
    #[account(
        mut,
        constraint = trade.seller == party.key() || trade.buyer == party.key() @ TradesureError::Unauthorized,
        seeds = [b"trade", trade.seller.as_ref(), &trade.trade_id.to_le_bytes()],
        bump = trade.bump
    )]
    pub trade: Account<'info, Trade>,
}

#[derive(Accounts)]
pub struct AcceptCancel<'info> {
    #[account(mut)]
    pub party: Signer<'info>,
    #[account(
        mut,
        constraint = trade.seller == party.key() || trade.buyer == party.key() @ TradesureError::Unauthorized,
        seeds = [b"trade", trade.seller.as_ref(), &trade.trade_id.to_le_bytes()],
        bump = trade.bump
    )]
    pub trade: Account<'info, Trade>,
    #[account(
        mut,
        seeds = [b"stats", trade.seller.as_ref()],
        bump = seller_stats.bump
    )]
    pub seller_stats: Account<'info, SellerStats>,
    #[account(
        constraint = mint.key() == trade.mint @ TradesureError::WrongMint,
        constraint = mint.to_account_info().owner == &token_program.key() @ TradesureError::Unauthorized
    )]
    pub mint: InterfaceAccount<'info, Mint>,
    #[account(
        mut,
        constraint = vault.owner == trade.key() @ TradesureError::Unauthorized,
        constraint = vault.mint == trade.mint @ TradesureError::WrongMint,
        constraint = vault.to_account_info().owner == &token_program.key() @ TradesureError::Unauthorized
    )]
    pub vault: InterfaceAccount<'info, TokenAccount>,
    #[account(
        mut,
        constraint = buyer_token.owner == trade.buyer @ TradesureError::Unauthorized,
        constraint = buyer_token.mint == trade.mint @ TradesureError::WrongMint,
        constraint = buyer_token.to_account_info().owner == &token_program.key() @ TradesureError::Unauthorized
    )]
    pub buyer_token: InterfaceAccount<'info, TokenAccount>,
    pub token_program: Interface<'info, TokenInterface>,
}

#[derive(Accounts)]
pub struct MutualCancel<'info> {
    #[account(mut)]
    pub seller: Signer<'info>,
    #[account(mut)]
    pub buyer: Signer<'info>,
    #[account(
        mut,
        has_one = seller,
        has_one = buyer,
        seeds = [b"trade", trade.seller.as_ref(), &trade.trade_id.to_le_bytes()],
        bump = trade.bump
    )]
    pub trade: Account<'info, Trade>,
    #[account(
        mut,
        seeds = [b"stats", trade.seller.as_ref()],
        bump = seller_stats.bump
    )]
    pub seller_stats: Account<'info, SellerStats>,
    #[account(
        constraint = mint.key() == trade.mint @ TradesureError::WrongMint,
        constraint = mint.to_account_info().owner == &token_program.key() @ TradesureError::Unauthorized
    )]
    pub mint: InterfaceAccount<'info, Mint>,
    #[account(
        mut,
        constraint = vault.owner == trade.key() @ TradesureError::Unauthorized,
        constraint = vault.mint == trade.mint @ TradesureError::WrongMint,
        constraint = vault.to_account_info().owner == &token_program.key() @ TradesureError::Unauthorized
    )]
    pub vault: InterfaceAccount<'info, TokenAccount>,
    #[account(
        mut,
        constraint = buyer_token.owner == buyer.key() @ TradesureError::Unauthorized,
        constraint = buyer_token.mint == trade.mint @ TradesureError::WrongMint,
        constraint = buyer_token.to_account_info().owner == &token_program.key() @ TradesureError::Unauthorized
    )]
    pub buyer_token: InterfaceAccount<'info, TokenAccount>,
    pub token_program: Interface<'info, TokenInterface>,
}

#[derive(Accounts)]
pub struct CloseTrade<'info> {
    #[account(mut)]
    pub seller: Signer<'info>,
    #[account(
        mut,
        has_one = seller,
        close = seller,
        seeds = [b"trade", trade.seller.as_ref(), &trade.trade_id.to_le_bytes()],
        bump = trade.bump
    )]
    pub trade: Account<'info, Trade>,
    #[account(
        constraint = mint.key() == trade.mint @ TradesureError::WrongMint,
        constraint = mint.to_account_info().owner == &token_program.key() @ TradesureError::Unauthorized
    )]
    pub mint: InterfaceAccount<'info, Mint>,
    #[account(
        mut,
        constraint = vault.owner == trade.key() @ TradesureError::Unauthorized,
        constraint = vault.mint == trade.mint @ TradesureError::WrongMint,
        constraint = vault.to_account_info().owner == &token_program.key() @ TradesureError::Unauthorized
    )]
    pub vault: InterfaceAccount<'info, TokenAccount>,
    pub token_program: Interface<'info, TokenInterface>,
}
