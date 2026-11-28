import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  webpack: (config, { isServer }) => {
    if (!isServer) {
      // Solana libraries reference Node built-ins they never use in the browser.
      config.resolve.fallback = { ...config.resolve.fallback, fs: false, os: false, path: false, crypto: false };
    }
    return config;
  },
};

export default nextConfig;
