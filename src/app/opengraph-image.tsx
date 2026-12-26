import { ImageResponse } from "next/og";

export const runtime = "edge";
export const alt = "STUDENT 360 — Academic & Career Ecosystem";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/**
 * Privacy-safe Open Graph social preview card in the Pale Sage & Ivory palette.
 * Contains strictly public brand information — zero student PII.
 */
export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          height: "100%",
          width: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "linear-gradient(135deg, #f7f5ed 0%, #eff2e9 55%, #e8ede3 100%)",
          padding: "72px",
          fontFamily: "Georgia, serif",
          color: "#29352e",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "18px" }}>
          <div
            style={{
              width: "52px",
              height: "52px",
              borderRadius: "14px",
              background: "#496653",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "#f7f5ed",
              fontSize: "24px",
              fontWeight: 700,
              fontFamily: "sans-serif",
            }}
          >
            S
          </div>
          <span
            style={{
              fontSize: "26px",
              letterSpacing: "0.08em",
              fontWeight: 600,
              color: "#496653",
              fontFamily: "sans-serif",
            }}
          >
            STUDENT 360
          </span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "20px", maxWidth: "940px" }}>
          <div style={{ fontSize: "64px", lineHeight: 1.08, fontWeight: 500, color: "#29352e" }}>
            Your calm, intelligent academic &amp; career ecosystem.
          </div>
          <div style={{ fontSize: "26px", color: "#58655c", fontFamily: "sans-serif", lineHeight: 1.4 }}>
            Career readiness · Learning paths · Projects &amp; GitHub · Scholarships · Research · Voice-first JARVIS
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderTop: "2px solid #d8ddcf",
            paddingTop: "24px",
            fontSize: "20px",
            color: "#647067",
            fontFamily: "sans-serif",
          }}
        >
          <span>Privacy-first · Supabase Cloud · Real verified data</span>
          <span style={{ color: "#9f8048", fontWeight: 600 }}>Pale Sage &amp; Ivory</span>
        </div>
      </div>
    ),
    { ...size }
  );
}
