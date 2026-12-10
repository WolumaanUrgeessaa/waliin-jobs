import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    agentUpgrade: "security",
  },
  // Cache Components (Next 16 opt-in) is disabled: our data pages render per
  // request against the API (force-dynamic) so builds never require a running
  // backend and listings stay fresh. Revisit when adopting "use cache".
  cacheComponents: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  images: {
    remotePatterns: [
      // Google profile photos (accounts.google.com, lh3.googleusercontent.com, etc.)
      { protocol: "https", hostname: "*.googleusercontent.com" },
      { protocol: "https", hostname: "lh3.googleusercontent.com" },
      // LinkedIn profile photos
      { protocol: "https", hostname: "media.licdn.com" },
      { protocol: "https", hostname: "*.licdn.com" },
      // Facebook profile photos
      { protocol: "https", hostname: "graph.facebook.com" },
      { protocol: "https", hostname: "*.fbcdn.net" },
      { protocol: "https", hostname: "*.facebook.com" },
    ],
  },
};

export default nextConfig;
