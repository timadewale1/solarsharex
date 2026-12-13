import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  serverExternalPackages: ["@sparticuz/chromium", "playwright-core"],
  outputFileTracingIncludes: {
    "/api/iot/baanool": ["./node_modules/@sparticuz/chromium/bin/**/*"],
  },
};
export default nextConfig;
