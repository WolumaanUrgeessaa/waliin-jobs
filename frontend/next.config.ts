import type { NextConfig } from "next";

const nextConfig: NextConfig = {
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
};

export default nextConfig;
