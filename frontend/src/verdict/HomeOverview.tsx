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
    summary,
    snapshot,
    communityFresh,
    failed,
    board,
    target,
    refresh,
    refreshing,
  } = useOverviewData(params);

  return (
    <Verdict
      snapshot={snapshot}
      fresh={communityFresh}
      samplePreview={samplePreview}
      initialTime={initialTime}
      savedAt={
        board.offlineCached || (board.error && board.data)
          ? board.retrievedAt
          : null
      }
      fromCache={board.offlineCached}
      loading={target.loading}
      summaryLoading={summary.loading}
      summaryFailed={!!summary.error || summary.stale}
      failed={failed || board.stale}
      summary={summary.stale ? null : summary.data}
      refresh={refresh}
      refreshing={refreshing}
    />
  );
}
