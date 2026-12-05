import type { NextConfig } from "next";
import pkg from "./package.json";

// Security headers on every page and API response. A light set on purpose: no script rules
// (Next.js needs a nonce for those, see docs/decisions.md), only ones that can't break the app.
export const SECURITY_HEADERS = [
  // No other site can show the app in a frame (clickjacking); no plugins; <base> can't redirect links.
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'" },
  // Files are only run as the type the server says they are.
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Other sites see only the domain, never a page's full address.
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Browser features the app doesn't use stay off.
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Shown in Settings; comes from package.json, so each release bump updates it.
  env: { NEXT_PUBLIC_APP_VERSION: pkg.version },
  async headers() {
    return [{ source: "/:path*", headers: SECURITY_HEADERS }];
  },
};

export default nextConfig;
