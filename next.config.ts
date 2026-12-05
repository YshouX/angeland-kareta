import type { NextConfig } from "next";
import { publicMediaBase } from "./src/lib/public-media-base";

const media = publicMediaBase();

const nextConfig: NextConfig = {
  headers() {
    return [{
      source: "/sign-in",
      headers: [
        { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
        { key: "X-Frame-Options", value: "DENY" },
      ],
    }];
  },
  images: {
    remotePatterns: media?.protocol === "https:" ? [new URL("**", media)] : [],
    maximumRedirects: 0,
  },
  allowedDevOrigins: process.env.DEV_ALLOWED_ORIGINS?.split(",").map((host) => host.trim()).filter(Boolean),
  experimental: {
    agentUpgrade: "security",
  },
  logging: {
    // The development logger otherwise prints Server Action arguments, including sign-in credentials.
    serverFunctions: false,
    // The OAuth callback URL contains a short-lived authorization code.
    incomingRequests: { ignore: [/^\/api\/auth\/callback\/google(?:\?|$)/] },
  },
  /* config options here */
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
