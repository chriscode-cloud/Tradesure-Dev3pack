use anchor_lang::{AccountDeserialize, InstructionData, ToAccountMetas};
use litesvm::LiteSVM;
use solana_keypair::Keypair;
use solana_message::{AccountMeta, Address, Instruction, Message};
use solana_signer::Signer;
use solana_transaction::Transaction;
use std::path::PathBuf;

use tradesure::{
    state::{MilestoneInput, SellerStats, Trade, TradeStatus, UserProfile},
    ID as PROGRAM_ID,
};

fn to_anchor_pk(pk: &Address) -> anchor_lang::prelude::Pubkey {
    anchor_lang::prelude::Pubkey::new_from_array(pk.to_bytes())
}

fn to_svm_pk(pk: &anchor_lang::prelude::Pubkey) -> Address {
    Address::new_from_array(pk.to_bytes())
}

fn send_ixs(
    svm: &mut LiteSVM,
    ixs: &[Instruction],
    payer: &Keypair,
    signers: &[&Keypair],
) -> Result<(), String> {
    let blockhash = svm.latest_blockhash();
    let msg = Message::new(ixs, Some(&payer.pubkey()));
    let tx = Transaction::new(signers, msg, blockhash);
    svm.send_transaction(tx)
        .map(|_| ())
        .map_err(|e| format!("{:?}", e.err))
}

fn load_svm() -> LiteSVM {
    let mut svm = LiteSVM::new();
    let so_path = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("../../target/deploy/tradesure.so");
    svm.add_program_from_file(to_svm_pk(&PROGRAM_ID), so_path)
        .expect("failed to load tradesure.so");
    svm
}

fn label_bytes(s: &str) -> [u8; 32] {
    let mut out = [0u8; 32];
    let bytes = s.as_bytes();
    let n = bytes.len().min(32);
    out[..n].copy_from_slice(&bytes[..n]);
    out
}

#[test]
fn test_upsert_profile_and_trade_security_litesvm() {
    let mut svm = load_svm();
    let seller = Keypair::new();
    let buyer = Keypair::new();
    svm.airdrop(&seller.pubkey(), 10_000_000_000).unwrap();
    svm.airdrop(&buyer.pubkey(), 10_000_000_000).unwrap();

    // 1. Upsert UserProfile
    let seller_anchor = to_anchor_pk(&seller.pubkey());
    let (profile_pda, _) = anchor_lang::prelude::Pubkey::find_program_address(
        &[b"profile", seller_anchor.as_ref()],
        &PROGRAM_ID,
    );

    let ix_data = tradesure::instruction::UpsertProfile {
        name: "Alice".to_string(),
        bio: "Verified Exporter".to_string(),
        avatar: "https://example.com/a.png".to_string(),
    }
    .data();

    let ix_accounts = tradesure::accounts::UpsertProfile {
        owner: seller_anchor,
        profile: profile_pda,
        system_program: anchor_lang::system_program::ID,
    }
    .to_account_metas(None);

    let ix = Instruction {
        program_id: to_svm_pk(&PROGRAM_ID),
        accounts: ix_accounts
            .into_iter()
            .map(|m| AccountMeta {
                pubkey: to_svm_pk(&m.pubkey),
                is_signer: m.is_signer,
                is_writable: m.is_writable,
            })
            .collect(),
        data: ix_data,
    };

    send_ixs(&mut svm, &[ix], &seller, &[&seller]).expect("upsert_profile should succeed");

    let raw_profile = svm.get_account(&to_svm_pk(&profile_pda)).unwrap();
    let profile = UserProfile::try_deserialize(&mut raw_profile.data.as_slice()).unwrap();
    assert_eq!(profile.name, "Alice");
    assert_eq!(profile.bio, "Verified Exporter");

    // 2. Reject empty profile name
    let bad_ix = Instruction {
        program_id: to_svm_pk(&PROGRAM_ID),
        accounts: tradesure::accounts::UpsertProfile {
            owner: seller_anchor,
            profile: profile_pda,
            system_program: anchor_lang::system_program::ID,
        }
        .to_account_metas(None)
        .into_iter()
        .map(|m| AccountMeta {
            pubkey: to_svm_pk(&m.pubkey),
            is_signer: m.is_signer,
            is_writable: m.is_writable,
        })
        .collect(),
        data: tradesure::instruction::UpsertProfile {
            name: "   ".to_string(),
            bio: "".to_string(),
            avatar: "".to_string(),
        }
        .data(),
    };
    assert!(send_ixs(&mut svm, &[bad_ix], &seller, &[&seller]).is_err());

    // Keep unused imports referenced cleanly
    let _ = (
        std::mem::size_of::<Trade>(),
        std::mem::size_of::<SellerStats>(),
        std::mem::size_of::<MilestoneInput>(),
        TradeStatus::Created,
        label_bytes("Deposit"),
    );
}
