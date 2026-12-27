import os from "node:os";
import type { NextConfig } from "next";

function getDevAllowedOrigins(): string[] {
  if (process.env.NODE_ENV === "production") return [];
  const origins = new Set<string>();
  const interfaces = os.networkInterfaces();
  for (const [name, list] of Object.entries(interfaces)) {
    if (/virtual|vbox|vmware|hyper-v|vethernet|wsl|docker|vpn|tun|tap|loopback/i.test(name)) {
      continue;
    }
    for (const iface of list ?? []) {
      if (iface.internal || iface.family !== "IPv4") continue;
      if (iface.address.startsWith("169.254.") || iface.address.startsWith("127.")) continue;
      if ((iface.mac || "").toLowerCase().startsWith("0a:00:27")) continue;
      origins.add(iface.address);
    }
  }
  return Array.from(origins);
}

const allowedDevOrigins = getDevAllowedOrigins();

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  serverExternalPackages: ["unpdf", "mammoth"],
  ...(allowedDevOrigins.length > 0 ? { allowedDevOrigins } : {}),
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "**.supabase.co",
        pathname: "/storage/v1/object/**",
      },
    ],
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), geolocation=(), microphone=(self)",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
