"use client";

import { useEffect, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { upsertProfileIx, type ProfileDraft } from "@/lib/actions";
import { safeWebHref } from "@/lib/config";
import { useProgram, useTx } from "@/lib/hooks";
import { PROFILE_LIMITS } from "@/lib/program";
import type { UserProfile } from "@/lib/types";
import { Button, FieldError, Input, Label, Notice, Textarea } from "./ui";

const EMPTY: ProfileDraft = { name: "", bio: "", avatar: "" };
const bytes = (value: string) => new TextEncoder().encode(value).length;

/** Writes the profile PDA with a wallet-approved transaction. */
export function ProfileEditor({ profile, onSaved }: { profile: UserProfile | null; onSaved: () => void }) {
  const { publicKey } = useWallet();
  const program = useProgram();
  const { run, pending } = useTx();
  const [draft, setDraft] = useState<ProfileDraft>(EMPTY);
  const [touch, setTouch] = useState(false);

  useEffect(() => {
    setDraft(profile ? { name: profile.name, bio: profile.bio, avatar: profile.avatar } : EMPTY);
  }, [profile]);

  const nameBytes = bytes(draft.name);
  const bioBytes = bytes(draft.bio);
  const avatarBytes = bytes(draft.avatar);
  const avatarHref = safeWebHref(draft.avatar);
  const invalid = {
    name: nameBytes === 0 || nameBytes > PROFILE_LIMITS.name,
    bio: bioBytes > PROFILE_LIMITS.bio,
    avatar: avatarBytes > PROFILE_LIMITS.avatar || (draft.avatar.trim().length > 0 && !avatarHref),
  };
  const hasError = Object.values(invalid).some(Boolean);

  const set = (key: keyof ProfileDraft, value: string) => {
    setTouch(true);
    setDraft((current) => ({ ...current, [key]: value }));
  };

  const save = async () => {
    setTouch(true);
    if (!publicKey || hasError) return;
    const signature = await run(
      "profile",
      profile ? "Profile updated on Solana" : "Profile created on Solana",
      async () => [await upsertProfileIx(program, publicKey, draft)],
    );
    if (signature) onSaved();
  };

  return (
    <form
      className="mt-5 space-y-4 border-t border-line pt-5"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <div>
        <Label htmlFor="profile-name" hint={`${nameBytes}/${PROFILE_LIMITS.name} bytes`}>Display name</Label>
        <Input
          id="profile-name"
          value={draft.name}
          invalid={touch && invalid.name}
          maxLength={PROFILE_LIMITS.name * 2}
          placeholder="How buyers should see you"
          onChange={(event) => set("name", event.target.value)}
        />
        {touch && invalid.name && <FieldError>Use 1 to {PROFILE_LIMITS.name} bytes.</FieldError>}
      </div>

      <div>
        <Label htmlFor="profile-bio" hint={`${bioBytes}/${PROFILE_LIMITS.bio} bytes`}>About you</Label>
        <Textarea
          id="profile-bio"
          value={draft.bio}
          invalid={touch && invalid.bio}
          placeholder="What you do, where you work, and how you deliver"
          onChange={(event) => set("bio", event.target.value)}
        />
        {touch && invalid.bio && <FieldError>Keep this under {PROFILE_LIMITS.bio} bytes.</FieldError>}
      </div>

      <div>
        <Label htmlFor="profile-avatar" hint={`${avatarBytes}/${PROFILE_LIMITS.avatar} bytes`}>
          Avatar link <span className="font-normal text-muted">(optional)</span>
        </Label>
        <Input
          id="profile-avatar"
          value={draft.avatar}
          invalid={touch && invalid.avatar}
          placeholder="https://… or ipfs://…"
          onChange={(event) => set("avatar", event.target.value)}
        />
        {touch && invalid.avatar && <FieldError>Use an http(s) or ipfs:// image link under {PROFILE_LIMITS.avatar} bytes.</FieldError>}
      </div>

      <Notice tone="info" title="Saved to Solana">
        This writes one profile account owned by your wallet. Your wallet will ask you to approve the transaction; a small
        amount of SOL covers rent and network fees.
      </Notice>

      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" loading={pending === "profile"} disabled={!publicKey}>
          {profile ? "Save profile" : "Create profile"}
        </Button>
        {!publicKey && <span className="text-xs text-muted">Connect your wallet to save.</span>}
      </div>
    </form>
  );
}
