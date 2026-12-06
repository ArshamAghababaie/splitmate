import type { NextConfig } from "next";

const buildId = process.env.VERCEL_GIT_COMMIT_SHA ?? Date.now().toString();

const nextConfig: NextConfig = {
  generateBuildId: async () => buildId,
  experimental: {
    // Keep visited (dynamic) pages in the client router cache for a minute so
    // switching tabs does not wait on a server round-trip. Page data itself
    // lives in the SWR cache and is revalidated separately.
    staleTimes: {
      dynamic: 60,
    },
  },
  env: {
    NEXT_PUBLIC_BUILD_ID: buildId,
  },
  async headers() {
    return [
      {
        source: "/manifest.json",
        headers: [
          {
            key: "Content-Type",
            value: "application/manifest+json",
          },
        ],
      },
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
    ];
  },
};

export default nextConfig;
