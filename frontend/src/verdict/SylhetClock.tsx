"use client";

import { useEffect, useState } from "react";

const sylhetClock = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Dhaka",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

export function SylhetClock({ english }: { english: boolean }) {
  const [time, setTime] = useState("");
  useEffect(() => {
    const tick = () => setTime(sylhetClock.format(new Date()));
    tick();
    const timer = window.setInterval(tick, 250);
    return () => window.clearInterval(timer);
  }, []);

  const [hour = 0, minute = 0, second = 0] = time.split(":").map(Number);
  const label = english
    ? `Ali Amjad's Clock${time ? `: ${time}, Sylhet time` : ""}`
    : `আলী আমজদের ঘড়ি${time ? `: সিলেটের সময় ${time.replace(/\d/g, (digit) => "০১২৩৪৫৬৭৮৯"[Number(digit)])}` : ""}`;

  const faceTime = time.slice(0, 5);
  const displayTime = english
    ? faceTime
    : faceTime.replace(/\d/g, (digit) => "০১২৩৪৫৬৭৮৯"[Number(digit)]);

  return (
    <span className="verdict-clock-tile">
      <svg
        className="verdict-sylhet-clock"
        viewBox="0 0 32 47"
        role="img"
        aria-label={label}
        focusable="false"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <title>{label}</title>
        <rect
          className="verdict-clock-perimeter"
          x="0.65"
          y="0.65"
          width="30.7"
          height="45.7"
          rx="6"
          pathLength="100"
          aria-hidden="true"
        />
        <path
          className="verdict-clock-tower"
          d="M16 1.5V5M6 11 16 4.5 26 11H6Zm3.5 0v14m13-14v14M7 25h18M5 28h22M5 28v11m22-11v11M5 39h22M3.5 42h25M2 45h28"
        />
        <circle cx="16" cy="16" r="5.7" fill="var(--surface, white)" />
        <path
          d="M16 16v-2.6"
          strokeWidth="1.4"
          transform={`rotate(${(hour % 12) * 30 + minute / 2} 16 16)`}
        />
        <path
          d="M16 16v-3.7"
          strokeWidth="1.15"
          transform={`rotate(${minute * 6 + second / 10} 16 16)`}
        />
        <g
          className="verdict-clock-seconds"
          transform={`rotate(${second * 6} 16 16)`}
        >
          <path
            className="verdict-clock-second"
            d="M16 17v-5.2"
            strokeWidth=".8"
          />
          <g className="verdict-clock-orbit" aria-hidden="true">
            <path d="M12.2 10.6A6.6 6.6 0 0 1 16 9.4" strokeWidth=".75" />
            <circle cx="16" cy="9.4" r=".9" stroke="none" />
          </g>
        </g>
        <text
          className="verdict-clock-time"
          x="16"
          y="35"
          textAnchor="middle"
          aria-hidden="true"
        >
          {displayTime}
        </text>
      </svg>
    </span>
  );
}
