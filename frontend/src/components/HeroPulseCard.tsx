"use client";

import { usePlaceLabel, useTranslations } from "../language";
import { formatNumber } from "../bangla";
import type { CommunitySummary } from "../evidence-types";
import { useTilt } from "../tilt";
import { Link } from "../navigation";
import { LuActivity, LuArrowRight, LuBookOpen, LuMapPin } from "../icons";

type Area = { name_bn: string; name_en?: string | null } | null | undefined;

type Props = {
  area: Area;
  loading: boolean;
  community?: CommunitySummary | null;
  fresh: boolean;
  verifiedAreas?: number | null;
  verifiedNotices?: number | null;
  scheduledAreas?: number | null;
  fictional?: boolean;
  onChooseArea: (trigger: HTMLElement) => void;
};

const RADIUS = 52;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/**
 * Hero side panel. Every figure comes from the public API; nothing is
 * estimated. When no recent community report exists the state is shown as
 * unknown rather than "on" or "off".
 */
export function HeroPulseCard({
  area,
  loading,
  community,
  fresh,
  verifiedAreas,
  verifiedNotices,
  scheduledAreas,
  fictional,
  onChooseArea,
}: Props) {
  const t = useTranslations();
  const place = usePlaceLabel();
  const tilt = useTilt<HTMLElement>(5);
  const withPower = fresh ? (community?.with_power ?? 0) : 0;
  const withoutPower = fresh ? (community?.without_power ?? 0) : 0;
  const total = withPower + withoutPower;
  const reporters = fresh ? (community?.unique_reporters ?? 0) : 0;
  const lowConfidence = !fresh || Boolean(community?.low_confidence);
  const state = !area
    ? "idle"
    : total === 0
      ? "quiet"
      : lowConfidence
        ? "uncertain"
        : withPower > withoutPower
          ? "on"
          : withoutPower > withPower
            ? "off"
            : "mixed";
  const share = total ? withPower / total : 0;
  const dash = total ? Math.max(share * CIRCUMFERENCE, 4) : 0;
  const minutes = community?.window_minutes ?? 60;
  const statusText =
    state === "idle"
      ? t("এলাকা বাছলে গত এক ঘণ্টার মানুষের রিপোর্ট এখানে দেখাবে।")
      : state === "quiet"
        ? t("সাম্প্রতিক কোনো রিপোর্ট নেই — বর্তমান অবস্থা অজানা।")
        : state === "uncertain"
          ? t("রিপোর্ট কম — পুরো এলাকার অবস্থা নিশ্চিত নয়।")
          : t(
              "গত {0} মিনিটে {1}টি রিপোর্টে বিদ্যুৎ আছে, {2}টিতে নেই।",
              formatNumber(minutes),
              formatNumber(withPower),
              formatNumber(withoutPower),
            );
  const stateLabel: Record<string, string> = {
    idle: t("এলাকা বাছাই হয়নি"),
    quiet: t("তথ্য নেই"),
    uncertain: t("রিপোর্ট কম — অবস্থা নিশ্চিত নয়"),
    on: t("বেশিরভাগ রিপোর্টে বিদ্যুৎ আছে"),
    off: t("বেশিরভাগ রিপোর্টে বিদ্যুৎ নেই"),
    mixed: t("মিশ্র রিপোর্ট"),
  };
  const stats = (
    [
      [t("যাচাইকৃত এলাকা"), verifiedAreas],
      [t("প্রকাশিত নোটিশ"), verifiedNotices],
      [t("আজ ঘোষিত লোডশেডিং"), scheduledAreas],
    ] as [string, number | null | undefined][]
  ).filter(([, value]) => value != null);
  return (
    <aside
      ref={tilt}
      className="hero-pulse-card"
      data-state={state}
      aria-label={t("এলাকার সংক্ষিপ্ত অবস্থা")}
    >
      <span className="hero-pulse-glare" aria-hidden="true" />
      <div className="hero-pulse-head">
        <span className="hero-pulse-live">
          <i aria-hidden="true" />
          {fictional ? t("অনুশীলন প্যানেল") : t("এলাকা প্যানেল")}
        </span>
        <span className="hero-pulse-scope">
          {t("মানুষের রিপোর্ট · সরকারি তথ্য নয়")}
        </span>
      </div>
      <p className="hero-pulse-area">
        <LuMapPin aria-hidden="true" />
        <span>
          {loading
            ? t("এলাকা লোড হচ্ছে…")
            : area
              ? place(area.name_bn, area.name_en ?? undefined)
              : t("কোনো এলাকা বাছাই করা হয়নি")}
        </span>
      </p>
      <div className="hero-pulse-body">
        <figure className="hero-pulse-ring" aria-hidden="true">
          <svg viewBox="0 0 120 120">
            <circle className="ring-track" cx="60" cy="60" r={RADIUS} />
            {total > 0 && (
              <circle className="ring-without" cx="60" cy="60" r={RADIUS} />
            )}
            {total > 0 && (
              <circle
                className="ring-with"
                cx="60"
                cy="60"
                r={RADIUS}
                strokeDasharray={`${dash} ${CIRCUMFERENCE}`}
              />
            )}
          </svg>
          <span className="hero-pulse-center">
            <svg
              className="hero-bulb-svg"
              viewBox="0 0 48 64"
              aria-hidden="true"
            >
              <path
                className="hero-bulb-glass"
                d="M24 4C13 4 5 12 5 22c0 7 4 11 7 15 2 3 3 5 3 8h18c0-3 1-5 3-8 3-4 7-8 7-15C43 12 35 4 24 4z"
              />
              <path className="hero-bulb-filament" d="M19 36v-8l5 4 5-4v8" />
              <path className="hero-bulb-base" d="M17 49h14M18 54h12M21 59h6" />
            </svg>
            <strong>{area && fresh ? formatNumber(reporters) : "—"}</strong>
            <small>{t("জন রিপোর্টকারী")}</small>
          </span>
        </figure>
        <div className="hero-pulse-copy">
          <strong className="hero-pulse-state">{stateLabel[state]}</strong>
          <p>{statusText}</p>
          <ul className="hero-pulse-legend" aria-hidden="true">
            <li data-kind="with">{t("বিদ্যুৎ আছে")}</li>
            <li data-kind="without">{t("বিদ্যুৎ নেই")}</li>
          </ul>
        </div>
      </div>
      {stats.length > 0 && (
        <dl className="hero-pulse-stats">
          {stats.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{formatNumber(value!)}</dd>
            </div>
          ))}
        </dl>
      )}
      <div className="hero-pulse-actions">
        {area ? (
          <a className="hero-pulse-primary" href="#quick-report">
            <LuActivity aria-hidden="true" />
            {t("নিজের সংযোগের খবর দিন")}
          </a>
        ) : (
          <button
            type="button"
            className="hero-pulse-primary"
            aria-haspopup="dialog"
            disabled={loading}
            onClick={(event) => onChooseArea(event.currentTarget)}
          >
            <LuMapPin aria-hidden="true" />
            {t("এলাকা নির্বাচন করুন")}
          </button>
        )}
        <Link className="hero-pulse-secondary" to="/notices">
          <LuBookOpen aria-hidden="true" />
          {t("ঘোষিত সময়সূচি")}
          <LuArrowRight aria-hidden="true" />
        </Link>
      </div>
    </aside>
  );
}
