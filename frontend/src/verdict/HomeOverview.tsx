"use client";

import { useSearchParams } from "../navigation";
import { useOverviewData } from "../overview-data";
import Verdict from "./Verdict";

export function HomeOverview({
  samplePreview,
  initialTime,
}: {
  samplePreview: boolean;
  initialTime: number;
}) {
  const [params] = useSearchParams();
  const {
    selected,
    snapshot,
    communityFresh,
    failed,
    board,
    refresh,
    refreshing,
  } = useOverviewData(params);

  return (
    <Verdict
      snapshot={snapshot}
      fresh={communityFresh}
      samplePreview={samplePreview}
      initialTime={initialTime}
      failed={failed || board.stale}
      unselectedNoticeFailed={!selected && failed}
      refresh={refresh}
      refreshing={refreshing}
    />
  );
}
