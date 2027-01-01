import type { NextConfig } from "next";

const headers = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=31536000" }
];
// Links that work like a key must not leak to other sites or show up in search results.
const secret = [...headers.filter((h) => h.key !== "Referrer-Policy"), { key: "Referrer-Policy", value: "no-referrer" }, { key: "X-Robots-Tag", value: "noindex, nofollow" }];

export default {
  output: "standalone",
  poweredByHeader: false,
  devIndicators: false,
  experimental: { serverActions: { bodySizeLimit: "3mb" } },
  async headers() {
    return [
      { source: "/:path*", headers },
      ...["/p/:path*", "/gate/:path*", "/reset/:path*", "/club/reset/:path*", "/c/:path*", "/admin/:path*", "/g/:slug/app/:path*"].map((source) => ({ source, headers: secret }))
    ];
  }
} satisfies NextConfig;
