import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useCurrentPath } from "./navigation";
import { CivicShell } from "./CivicShell";
import { useLabels } from "./verdict/Controls";
import { useSelectedArea } from "./selected-area";
import { usePolling, refreshVisible } from "./polling";
import { useCommunityFreshness } from "./components/LiveAreaStatus";
import type { CommunitySummary } from "./evidence-types";
export { Overview } from "./Overview";
export { Sources, Help as Roadmap } from "./SitePages";

function Services({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { l, num } = useLabels();
  const { area } = useSelectedArea();
  const [busy, setBusy] = useState(false);
  const query = usePolling<CommunitySummary>(
    area ? "/api/reports/summary?location_id=" + area.id : null,
    "public",
  );
  const fresh = useCommunityFreshness(query.data, query.stale);
  const stamp = query.data?.latest_observed_at;
  const status =
    fresh && stamp && query.data?.unique_reporters ? (
      <>
        <span className="live-dot" />
        {l("লাইভ · ", "Live · ")}
        {num(Math.max(0, Math.floor((Date.now() - Date.parse(stamp)) / 60000)))}
        {l(" মিনিট আগে", " min ago")}
      </>
    ) : (
      l("রিপোর্টের অপেক্ষায়", "Awaiting reports")
    );
  async function refresh() {
    setBusy(true);
    try {
      router.refresh();
      window.dispatchEvent(new Event("gridwatch-refresh"));
      await refreshVisible();
    } finally {
      setBusy(false);
    }
  }
  return (
    <CivicShell status={status} refreshing={busy} onRefresh={refresh}>
      {children}
    </CivicShell>
  );
}
export default function App({ children }: { children: ReactNode }) {
  const [path, query] = useCurrentPath().split("?");
  if (path === "/" && new URLSearchParams(query).get("view") !== "full")
    return children;
  return <Services>{children}</Services>;
}
