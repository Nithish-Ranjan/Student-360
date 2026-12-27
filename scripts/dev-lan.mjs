import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const VIRTUAL_NAME_RE =
  /virtual|vbox|vmware|hyper-v|vethernet|wsl|docker|vpn|tun|tap|tailscale|wireguard|zerotier|bluetooth|loopback|npcap/i;

const VIRTUAL_MAC_PREFIXES = [
  "0a:00:27", // VirtualBox Host-Only
  "00:05:69", // VMware
  "00:0c:29", // VMware
  "00:50:56", // VMware
  "00:15:5d", // Hyper-V
];

function isPhysicalCandidate(name, iface) {
  if (!iface || iface.internal || iface.family !== "IPv4") return false;
  if (!iface.address || iface.address.startsWith("127.") || iface.address.startsWith("169.254.")) {
    return false;
  }
  if (VIRTUAL_NAME_RE.test(name)) return false;
  const mac = (iface.mac || "").toLowerCase();
  if (mac && VIRTUAL_MAC_PREFIXES.some((prefix) => mac.startsWith(prefix))) {
    return false;
  }
  return true;
}

function detectActiveLanAddress() {
  const interfaces = os.networkInterfaces();
  const candidates = [];

  for (const [name, list] of Object.entries(interfaces)) {
    for (const iface of list || []) {
      if (!isPhysicalCandidate(name, iface)) continue;
      // Rank Wi-Fi / WLAN first, then Ethernet, then other physical interfaces
      let priority = 3;
      if (/wi-?fi|wlan|wireless/i.test(name)) priority = 1;
      else if (/ethernet|en\d+/i.test(name)) priority = 2;
      candidates.push({ name, address: iface.address, priority });
    }
  }

  candidates.sort((a, b) => a.priority - b.priority);
  return candidates[0] || null;
}

function readConfiguredProductionUrl() {
  const envPath = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return null;
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const match = line.match(/^NEXT_PUBLIC_APP_URL=(.+)$/);
    if (!match) continue;
    const val = match[1].trim().replace(/^["']|["']$/g, "");
    if (val.startsWith("https://") && !val.includes("localhost")) {
      return val;
    }
  }
  return null;
}

const port = process.env.PORT || "3000";
const detected = detectActiveLanAddress();
const prodUrl = readConfiguredProductionUrl();
const buildIdPath = path.join(process.cwd(), ".next", "BUILD_ID");

console.log("");
console.log("STUDENT 360 — Local Development Server");
console.log("--------------------------------------");
console.log(`  Local (this device):   http://localhost:${port}`);
if (detected) {
  console.log(`  LAN (same Wi-Fi only): http://${detected.address}:${port}  [${detected.name}]`);
} else {
  console.log("  LAN (same Wi-Fi only): No active physical Wi-Fi/Ethernet IPv4 adapter detected");
}
if (prodUrl) {
  console.log(`  Production (any net):  ${prodUrl}`);
} else {
  console.log("  Production (any net):  Deploy to Vercel for a permanent HTTPS URL");
}
if (fs.existsSync(buildIdPath)) {
  console.log("");
  console.log("  Note: A previous production build (.next/BUILD_ID) was detected.");
  console.log("        Do not run `npm run build` while `next dev` is running,");
  console.log("        or CSS chunks may collide and return HTTP 404.");
}
console.log("");

const nextBin = path.join(process.cwd(), "node_modules", "next", "dist", "bin", "next");
const child = spawn(process.execPath, [nextBin, "dev", "--hostname", "0.0.0.0", "--port", String(port)], {
  stdio: "inherit",
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    child.kill(signal);
  });
}

child.on("exit", (code) => {
  process.exit(code ?? 0);
});
