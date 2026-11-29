import cors from "cors";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { env } from "../config/env.js";
import { ServiceUnavailableError } from "../db/supabase.js";
import { GeminiUnavailableError } from "../services/gemini.js";

export const securityHeaders = helmet();

export const corsMiddleware = cors({
  origin(origin, callback) {
    if (!origin || env.corsOrigins.includes(origin)) {
      callback(null, true);
      return;
    }
    callback(new Error(`Origin ${origin} not allowed by CORS`));
  },
  credentials: true,
});

export const aiRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: "Too many AI agent requests. Please try again in a minute.",
  },
});

export function apiKeyAuth(req: Request, res: Response, next: NextFunction) {
  if (!env.isApiKeyEnabled) {
    next();
    return;
  }
  const headerKey = req.header("x-api-key")?.trim();
  const bearer = req.header("authorization")?.replace(/^Bearer\s+/i, "").trim();
  if (headerKey === env.API_KEY || bearer === env.API_KEY) {
    next();
    return;
  }
  res.status(401).json({ error: "Unauthorized: invalid or missing API key." });
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
) {
  if (err instanceof ZodError) {
    res.status(400).json({
      error: "Validation failed",
      details: err.flatten(),
    });
    return;
  }

  if (
    err instanceof ServiceUnavailableError ||
    err instanceof GeminiUnavailableError
  ) {
    res.status(err.statusCode).json({ error: err.message });
    return;
  }

  const message = err instanceof Error ? err.message : "Internal server error";
  const status =
    typeof (err as { statusCode?: number })?.statusCode === "number"
      ? (err as { statusCode: number }).statusCode
      : 500;

  res.status(status).json({
    error:
      env.NODE_ENV === "production" && status === 500
        ? "Internal server error"
        : message,
  });
}
