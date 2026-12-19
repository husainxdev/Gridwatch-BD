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
        viewBox="0 0 32 32"
        role="img"
        aria-label={label}
        focusable="false"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <title>{label}</title>
        <path d="M16 1.5v3M7.5 10.5 16 4l8.5 6.5H7.5Zm2.5 0v17m12-17v17M7.5 28h17m-19 2h21M13 27v-3a3 3 0 0 1 6 0v3" />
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
        <path
          className="verdict-clock-second"
          d="M16 17v-5.2"
          strokeWidth=".8"
          transform={`rotate(${second * 6} 16 16)`}
        />
      </svg>
      <span className="verdict-clock-time" aria-hidden="true">
        {displayTime}
      </span>
    </span>
  );
}
