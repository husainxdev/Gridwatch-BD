"use client";

import { useState } from "react";
import { useSelectedArea } from "./selected-area";
import { usePolling } from "./polling";
import { useCommunityFreshness } from "./components/LiveAreaStatus";
import type { AreaStatus, NoticePage } from "./evidence-types";
import type { HomeSummary } from "./components/CivicHomeSections";

export function useOverviewData(params: URLSearchParams) {
  const selection = useSelectedArea();

  const selected = selection.loading ? "" : (selection.area?.id ?? "");
  const requestedPage = Number(params.get("page") || 1);
  const page =
    Number.isSafeInteger(requestedPage) && requestedPage >= 1
      ? requestedPage
      : 1;
  const [refreshing, setRefreshing] = useState(false);
  const board = usePolling<AreaStatus>(
    selected
      ? `/api/area-overview?location_id=${encodeURIComponent(selected)}&page=${page}`
      : null,
    "public",
  );
  const notices = usePolling<NoticePage>(
    selected ? null : "/api/notices?page_size=3&include_schedule=true",
    "public",
  );
  const summary = usePolling<HomeSummary>("/api/home-summary", "public");
  const snapshot = board.data;
  const communityFresh = useCommunityFreshness(
    snapshot?.community,
    board.stale || snapshot?.available === false,
  );
  const target = selected ? board : notices;
  const source = selected
    ? snapshot?.notice_source_status
    : notices.data?.source_status;
  const failed = Boolean(target.error) || source?.state === "fetch_failed";
  const waking =
    target.phase === "waking_backend" || summary.phase === "waking_backend";
  async function refresh() {
    setRefreshing(true);
    try {
      await Promise.all([target.refresh(), summary.refresh()]);
    } finally {
      setRefreshing(false);
    }
  }
  return {
    selection,
    selected,
    page,
    refreshing,
    board,
    notices,
    summary,
    snapshot,
    communityFresh,
    target,
    source,
    failed,
    waking,
    refresh,
  };
}
