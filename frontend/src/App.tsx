import { useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useCurrentPath } from "./navigation";
import { CivicShell } from "./CivicShell";
import { useLabels } from "./verdict/Controls";
import { LuRefreshCw } from "react-icons/lu";
import { refreshVisible } from "./polling";
export { Overview } from "./Overview";
export { Sources, Help as Roadmap } from "./SitePages";

function Services({ children }: { children: ReactNode }) {
  const { l } = useLabels();
  const router = useRouter();
  const path = usePathname();
  const showRefresh = !["/login", "/register", "/forgot", "/reset"].includes(
    path,
  );
  const [busy, setBusy] = useState(false);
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
    <CivicShell>
      {showRefresh && (
        <button
          className="btn-refresh service-refresh"
          onClick={refresh}
          disabled={busy}
        >
          <LuRefreshCw aria-hidden size={16} /> {l("রিফ্রেশ", "Refresh")}
        </button>
      )}
      {children}
    </CivicShell>
  );
}
export default function App({ children }: { children: ReactNode }) {
  const [path] = useCurrentPath().split("?");
  if (path === "/") return children;
  return <Services>{children}</Services>;
}
