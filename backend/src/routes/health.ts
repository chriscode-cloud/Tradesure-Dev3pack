import { Router } from "express";
import { env } from "../config/env.js";
import { connection, PROGRAM_ID } from "../services/solana.js";

export const healthRouter = Router();

healthRouter.get("/", async (_req, res) => {
  let solanaRpcOk = false;
  let solanaSlot: number | null = null;
  let programDeployed = false;

  try {
    solanaSlot = await connection.getSlot("confirmed");
    solanaRpcOk = true;
    const programInfo = await connection.getAccountInfo(PROGRAM_ID, "confirmed");
    programDeployed = Boolean(programInfo?.executable);
  } catch {
    solanaRpcOk = false;
  }

  res.json({
    status: "ok",
    timestamp: new Date().toISOString(),
    cluster: env.SOLANA_CLUSTER,
    program_id: PROGRAM_ID.toBase58(),
    integrations: {
      solana_rpc: solanaRpcOk,
      solana_slot: solanaSlot,
      program_deployed: programDeployed,
      supabase_configured: env.isSupabaseConfigured,
      gemini_configured: env.isGeminiConfigured,
    },
  });
});
