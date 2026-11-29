import express from "express";
import {
  apiKeyAuth,
  corsMiddleware,
  errorHandler,
  securityHeaders,
} from "./middleware/security.js";
import { agentsRouter } from "./routes/agents.js";
import { healthRouter } from "./routes/health.js";
import { tradesRouter } from "./routes/trades.js";
import { transactionsRouter } from "./routes/transactions.js";

export function createApp() {
  const app = express();

  app.use(securityHeaders);
  app.use(corsMiddleware);
  app.use(express.json({ limit: "1mb" }));

  app.use("/api/health", healthRouter);

  app.use("/api/trades", apiKeyAuth, tradesRouter);
  app.use("/api/agents", apiKeyAuth, agentsRouter);
  app.use("/api/transactions", apiKeyAuth, transactionsRouter);

  app.use((_req, res) => {
    res.status(404).json({ error: "Endpoint not found" });
  });

  app.use(errorHandler);

  return app;
}
