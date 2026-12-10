import { ImageResponse } from "next/og";

export const dynamic = "force-static";

export function GET() {
  return new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 38,
          width: "100%",
          height: "100%",
          background: "#1b4d3e",
          color: "#fafaf5",
          fontSize: 106,
          fontWeight: 700,
          border: "18px solid #c9a86b",
        }}
      >
        <svg
          width="142"
          height="142"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <rect width="24" height="24" rx="5" fill="#fafaf5" />
          <path
            d="M13.5 4.5 6 13.5h5l-.5 6 7.5-9h-5l.5-6Z"
            stroke="#1b4d3e"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <span>GridWatch BD</span>
      </div>
    ),
    { width: 1200, height: 630 },
  );
}
