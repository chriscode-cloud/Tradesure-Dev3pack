import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(4000),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  CORS_ORIGINS: z.string().default("http://localhost:3000"),
  API_KEY: z.string().optional().default(""),
  GEMINI_API_KEY: z.string().optional().default(""),
  GEMINI_MODEL: z.string().default("gemini-3.8-flash"),
  SUPABASE_URL: z.string().optional().default(""),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional().default(""),
  SOLANA_CLUSTER: z.enum(["devnet", "testnet", "mainnet-beta"]).default("devnet"),
  SOLANA_RPC_URL: z.string().url().default("https://api.devnet.solana.com"),
  TRADESURE_PROGRAM_ID: z
    .string()
    .default("J9Nx1JbAyiJQxbzdKqTHnDHFLgith2dqfYV72oSwioTT"),
  USDC_MINT: z
    .string()
    .default("4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU"),
  SUPPORTED_MINTS: z
    .string()
    .default("4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU"),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error("Invalid environment configuration:", parsed.error.flatten());
  process.exit(1);
}

export const env = {
  ...parsed.data,
  corsOrigins: parsed.data.CORS_ORIGINS.split(",")
    .map((s) => s.trim())
    .filter(Boolean),
  supportedMints: new Set(
    parsed.data.SUPPORTED_MINTS.split(",")
      .map((s) => s.trim())
      .filter(Boolean),
  ),
  isSupabaseConfigured: Boolean(
    parsed.data.SUPABASE_URL.trim() &&
      parsed.data.SUPABASE_SERVICE_ROLE_KEY.trim(),
  ),
  isGeminiConfigured: Boolean(parsed.data.GEMINI_API_KEY.trim()),
  isApiKeyEnabled: Boolean(parsed.data.API_KEY.trim()),
};
