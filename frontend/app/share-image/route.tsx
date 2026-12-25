import { ImageResponse } from "next/og";

export const dynamic = "force-static";

export function GET() {
  return new ImageResponse(
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 38,
        width: "100%",
        height: "100%",
        background: "#0E1020",
        color: "#FFC843",
        fontSize: 106,
        fontWeight: 700,
        border: "18px solid #FFC843",
      }}
    >
      <svg
        width="142"
        height="142"
        viewBox="0 0 32 32"
        fill="none"
        aria-hidden="true"
      >
        <rect width="32" height="32" rx="9" fill="#7B1F2D" />
        <path
          d="M7 24L10 9H22L25 24ZM12 8C12 1 20 1 20 8M6 27H26"
          stroke="#FFF5DC"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path d="M18 11L12 18H16L14 23L21 15H17Z" fill="#FFC843" />
      </svg>
      <span>GridWatch BD</span>
    </div>,
    { width: 1200, height: 630 },
  );
}
