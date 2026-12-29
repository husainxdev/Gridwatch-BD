"use client";

import { useEffect, useState } from "react";
import { LuActivity, LuExternalLink } from "react-icons/lu";
import { api } from "../client";
import { useLabels } from "./Controls";

type PgcbHourlyPoint = {
  date: string;
  time: string;
  demand_mw: number | null;
  generation_mw: number | null;
  loadshed_mw: number | null;
};

type PgcbLiveResponse = {
  status: "ok" | "stale" | "unavailable";
  source_name: string;
  source_url: string;
  fetched_at: string | null;
  latest: PgcbHourlyPoint | null;
  history: PgcbHourlyPoint[];
  note: string | null;
};

export function PgcbLiveBar() {
  const { l, num } = useLabels();
  const [grid, setGrid] = useState<PgcbLiveResponse | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    api<PgcbLiveResponse>(
      "/api/grid/pgcb-live",
      { signal: controller.signal },
      false,
    )
      .then((res) => {
        if (!controller.signal.aborted) setGrid(res);
      })
      .catch(() => {
        // Fail silently when national grid feed is unreachable.
      });
    return () => controller.abort();
  }, []);

  if (!grid || grid.status === "unavailable" || !grid.latest) return null;

  const { demand_mw, generation_mw, loadshed_mw, date, time } = grid.latest;
  if (demand_mw == null && generation_mw == null && loadshed_mw == null) {
    return null;
  }

  const formatMw = (value: number | null) =>
    value == null
      ? l("তথ্য নেই", "N/A")
      : `${num(Math.round(value))} ${l("মেগাওয়াট", "MW")}`;

  const hasLoadshed = loadshed_mw != null && loadshed_mw > 0;

  return (
    <section
      className="panel pgcb-live-bar"
      aria-labelledby="pgcb-live-title"
      data-status={grid.status}
    >
      <div className="pgcb-live-head">
        <h2 id="pgcb-live-title">
          <LuActivity size={17} aria-hidden />
          {l("জাতীয় গ্রিড (পিজিসিবি)", "National grid (PGCB)")}
        </h2>
        <span className="pgcb-live-meta">
          <span
            className="pgcb-status-pill"
            data-stale={grid.status === "stale"}
          >
            {grid.status === "stale"
              ? l("আগের তথ্য", "Cached")
              : l("লাইভ", "Live")}
          </span>
          {(time || date) && (
            <small>{[time, date].filter(Boolean).join(" · ")}</small>
          )}
        </span>
      </div>
      <dl className="pgcb-metrics">
        <div>
          <dt>{l("চাহিদা", "Demand")}</dt>
          <dd className="tabular">{formatMw(demand_mw)}</dd>
        </div>
        <div>
          <dt>{l("উৎপাদন", "Generation")}</dt>
          <dd className="tabular">{formatMw(generation_mw)}</dd>
        </div>
        <div data-loadshed={hasLoadshed ? "active" : "none"}>
          <dt>{l("লোডশেডিং", "Loadshed")}</dt>
          <dd className="tabular">{formatMw(loadshed_mw)}</dd>
        </div>
      </dl>
      <div className="pgcb-live-foot">
        <small>
          {l(
            "জাতীয় গ্রিডের চাহিদা ও লোডশেডিং (সিলেট এলাকার সরাসরি ফিডার নয়)।",
            "National grid demand and loadshedding (not feeder-level Sylhet status).",
          )}
        </small>
        <a href={grid.source_url} target="_blank" rel="noreferrer">
          {l("পিজিসিবি উৎস", "PGCB source")}{" "}
          <LuExternalLink size={13} aria-hidden />
        </a>
      </div>
    </section>
  );
}
