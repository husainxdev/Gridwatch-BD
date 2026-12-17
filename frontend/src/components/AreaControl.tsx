"use client";

import type { ReactNode } from "react";
import { usePlaceLabel, useTranslations } from "../language";
import { LuMapPin } from "../icons";
import { useSelectedArea } from "../selected-area";
import { useSession } from "../session";
import { useTilt } from "../tilt";
import { SavedAreaSwitcher } from "./SavedAreaSwitcher";
import { PageBanner, Button } from "./ui";
import { SkeletonLine } from "./Skeleton";

export function AreaControl({
  compact = false,
  showSaved = true,
}: { compact?: boolean; showSaved?: boolean } = {}) {
  const placeLabel = usePlaceLabel();
  const t = useTranslations();
  const { user, checking } = useSession();
  const { area, loading, message, restoreFailed, refresh, open } =
    useSelectedArea();
  const tilt = useTilt<HTMLDivElement>(4);
  return (
    <div
      ref={tilt}
      className="selected-area shared-area"
      aria-label={t("বর্তমান এলাকা")}
    >
      <span className="glass-pod-glare" aria-hidden="true" />
      <LuMapPin className="dashboard-area-icon" aria-hidden="true" />
      <div className="dashboard-area-copy">
        <strong>
          {area ? (
            t("দেখছেন: {0}", placeLabel(area.name_bn, area.name_en))
          ) : loading ? (
            <SkeletonLine width="medium" />
          ) : (
            t("এখনো এলাকা বেছে নেওয়া হয়নি")
          )}
        </strong>
        {message && <p role="status">{t(message)}</p>}
      </div>
      {restoreFailed && (
        <Button type="button" className="btn-outline" onClick={refresh}>
          {t("আবার চেষ্টা করুন")}
        </Button>
      )}
      <Button
        type="button"
        className="btn-outline"
        aria-haspopup="dialog"
        disabled={loading}
        onClick={(event) => open(event.currentTarget)}
      >
        {t(compact && !area ? "এলাকা বেছে নিন" : "এলাকা বদলান")}
      </Button>
      {showSaved && !checking && user && (
        <SavedAreaSwitcher key={user.id} account={user.id} />
      )}
    </div>
  );
}

export function AreaPageBanner({
  section,
  children,
  className = "",
}: {
  section: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <PageBanner className={`area-page-banner ${className}`}>
      <div className="page-lead">
        <p className="eyebrow">{section}</p>
        {children}
      </div>
      <AreaControl />
    </PageBanner>
  );
}
