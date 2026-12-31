"use client";

import { useMemo } from "react";
import {
  DISTRIBUTOR_DIRECTORY_AS_OF,
  searchDistributors,
} from "../../lib/analytics/distributors.ts";
import { t, type GridLocale } from "../../i18n/index.ts";

export interface DistributorDirectoryProps {
  locale: GridLocale;
  query: string;
  onQueryChange: (next: string) => void;
}

export function DistributorDirectory({
  locale,
  query,
  onQueryChange,
}: DistributorDirectoryProps) {
  const results = useMemo(() => searchDistributors(query), [query]);

  return (
    <section
      className="rounded-xl border p-4 shadow-sm"
      style={{
        backgroundColor: "var(--surface-solid)",
        borderColor: "var(--border)",
      }}
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-bold" style={{ color: "var(--text)" }}>
          {t(locale, "sectionDistributors")}
        </h2>
        <span
          className="gw-tabular text-xs"
          style={{ color: "var(--text-secondary)" }}
        >
          {t(locale, "distributorDataAsOf")}: {DISTRIBUTOR_DIRECTORY_AS_OF}
        </span>
      </div>

      <label className="sr-only" htmlFor="gw-distributor-search">
        {t(locale, "distributorSearchPlaceholder")}
      </label>
      <input
        id="gw-distributor-search"
        type="search"
        value={query}
        onChange={(e) => onQueryChange(e.target.value)}
        placeholder={t(locale, "distributorSearchPlaceholder")}
        className="gw-touch-target mb-4 w-full rounded-lg border px-3 py-2 text-sm"
        style={{
          borderColor: "var(--border-strong)",
          backgroundColor: "var(--surface-muted)",
          color: "var(--text)",
        }}
      />

      {results.length === 0 ? (
        <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
          {t(locale, "distributorEmpty")}
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {results.map((d) => (
            <article
              key={d.code}
              className="rounded-lg border p-3.5"
              style={{
                borderColor: "var(--border)",
                backgroundColor: "var(--surface-muted)",
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className="rounded px-2 py-0.5 text-xs font-extrabold"
                  style={{
                    backgroundColor: "var(--pill-active-bg)",
                    color: "var(--pill-active-text)",
                  }}
                >
                  {d.code}
                </span>
                <span
                  className="gw-tabular text-xs font-semibold"
                  style={{ color: "var(--text-secondary)" }}
                >
                  {t(locale, "distributorHelpline")}: {d.helpline}
                </span>
              </div>
              <h3
                className="mt-2 text-sm font-bold"
                style={{ color: "var(--text)" }}
              >
                {locale === "bn" ? d.nameBn : d.nameEn}
              </h3>
              <p
                className="mt-1 text-xs"
                style={{ color: "var(--text-secondary)" }}
              >
                {locale === "bn" ? d.shortRoleBn : d.shortRoleEn}
              </p>
              <p
                className="mt-2 text-xs"
                style={{ color: "var(--text-secondary)" }}
              >
                <strong>Zones:</strong> {d.zones.join(", ")}
              </p>
              <a
                href={d.officialUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 inline-block text-xs font-semibold underline"
                style={{ color: "var(--gw-series-generation)" }}
              >
                {t(locale, "distributorOfficialSite")} ↗
              </a>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
