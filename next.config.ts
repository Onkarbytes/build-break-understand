import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Let phones on the LAN load dev scripts/HMR (Next 16 blocks non-localhost origins in dev).
  allowedDevOrigins: ["192.168.1.6"],
};

export default nextConfig;
