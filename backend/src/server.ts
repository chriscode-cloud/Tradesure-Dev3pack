import { createApp } from "./app.js";
import { env } from "./config/env.js";

const app = createApp();

app.listen(env.PORT, () => {
  console.log(
    `TradeSure backend listening on http://localhost:${env.PORT} (${env.SOLANA_CLUSTER}, program ${env.TRADESURE_PROGRAM_ID})`,
  );
});
