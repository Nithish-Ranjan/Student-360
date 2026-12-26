import type { Metadata, Viewport } from "next";
import { Fraunces, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { JarvisProvider } from "@/components/jarvis/jarvis-provider";
import { ToastProvider } from "@/components/ui/toast";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  display: "swap",
});

const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-fraunces",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_APP_URL?.startsWith("http")
      ? process.env.NEXT_PUBLIC_APP_URL
      : "http://localhost:3000"
  ),
  title: {
    default: "STUDENT 360 — Your Academic & Career Ecosystem",
    template: "%s · STUDENT 360",
  },
  description:
    "A calm, privacy-first student development ecosystem uniting academic progress, career readiness, scholarships, scholarly research, and JARVIS voice assistance.",
  openGraph: {
    type: "website",
    siteName: "STUDENT 360",
    title: "STUDENT 360 — Your Academic & Career Ecosystem",
    description:
      "Unite resumes, projects, learning, scholarships, research, and higher-education planning with voice-first JARVIS.",
  },
  twitter: {
    card: "summary_large_image",
    title: "STUDENT 360 — Your Academic & Career Ecosystem",
    description:
      "A calm, privacy-first student development ecosystem powered by real verified data.",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#f7f5ed",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${jakarta.variable} ${fraunces.variable}`}>
      <body className="min-h-[100svh] bg-canvas text-ink antialiased">
        <ToastProvider>
          <JarvisProvider>{children}</JarvisProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
