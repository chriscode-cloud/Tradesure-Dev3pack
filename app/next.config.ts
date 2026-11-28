import type { NextConfig } from "next";
import path from "node:path";

const publicAppUrl =
  process.env.NEXT_PUBLIC_APP_URL ||
  (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000");

const nextConfig: NextConfig = {
  reactStrictMode: true,
  output: "standalone",
  // NEXT_PUBLIC_* is inlined at build time. On Vercel, fall back to the
  // generated preview/deployment URL so sign-in messages show the right host.
  env: { NEXT_PUBLIC_APP_URL: publicAppUrl },
  // The repo root has an empty lockfile from the build pack; trace from app/
  // so the standalone server is self-contained for Docker.
  outputFileTracingRoot: path.resolve(process.cwd()),
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          ...(process.env.NODE_ENV === "production"
            ? [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }]
            : []),
        ],
      },
    ];
  },
  webpack: (config, { isServer }) => {
    // WalletConnect logs through pino but never uses its optional pretty printer.
    config.resolve.fallback = { ...config.resolve.fallback, "pino-pretty": false };
    config.ignoreWarnings = [
      ...(config.ignoreWarnings ?? []),
      { module: /node_modules[\\/].*[\\/]viem[\\/]node_modules[\\/]ox[\\/]/ },
      { module: /node_modules[\\/]pino[\\/]lib[\\/]tools\.js/ },
    ];
    if (!isServer) {
      // Solana libraries reference Node built-ins they never use in the browser.
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
        os: false,
        path: false,
        crypto: false,
      };
    }
    return config;
  },
};

export default nextConfig;
