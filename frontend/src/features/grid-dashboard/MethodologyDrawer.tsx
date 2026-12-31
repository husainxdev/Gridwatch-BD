"use client";

import { t, type GridLocale } from "../../i18n/index.ts";

export interface MethodologyDrawerProps {
  locale: GridLocale;
  open: boolean;
  onClose: () => void;
}

export function MethodologyDrawer({
  locale,
  open,
  onClose,
}: MethodologyDrawerProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="gw-methodology-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
    >
      <div
        className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl border p-6 shadow-xl"
        style={{
          backgroundColor: "var(--dialog)",
          borderColor: "var(--border-strong)",
          color: "var(--text)",
        }}
      >
        <div className="flex items-start justify-between gap-4">
          <h2 id="gw-methodology-title" className="text-lg font-extrabold">
            {t(locale, "methodologyTitle")}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="gw-touch-target rounded-lg border px-3 py-1.5 text-xs font-semibold"
            style={{
              borderColor: "var(--border-strong)",
              backgroundColor: "var(--surface-solid)",
              color: "var(--text)",
            }}
          >
            {t(locale, "close")}
          </button>
        </div>

        <div
          className="mt-4 space-y-4 text-sm leading-relaxed"
          style={{ color: "var(--text-secondary)" }}
        >
          <p>{t(locale, "methodologySourceDesc")}</p>
          <p>{t(locale, "methodologyPowerVsEnergy")}</p>
          <p>{t(locale, "methodologyAnomalyExplain")}</p>
          <p>
            <a
              href="https://erp.powergrid.gov.bd/w/generations/view_generations"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold underline"
              style={{ color: "var(--gw-series-generation)" }}
            >
              {t(locale, "methodologyOfficialLink")} ↗
            </a>
          </p>
        </div>
      </div>
    </div>
  );
}
