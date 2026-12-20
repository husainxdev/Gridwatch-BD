"use client";

import { useLanguage, usePlaceLabel, useTranslations } from "./language";
import { formatNumber, uiLabel } from "./bangla";
import {
  PageHeading,
  Button,
  SectionHeading,
  PageBanner,
} from "./components/ui";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  LuArrowRight,
  LuArrowLeft,
  LuMapPin,
  LuSearch,
  LuX,
  LuChevronRight,
  LuExternalLink,
  LuInfo,
  LuRefreshCw,
  LuLayers,
  LuCircleCheck,
} from "./icons";
import { api, ApiError, shortTime, type Page } from "./client";
import { usePageRevision } from "./navigation";
import { Link, useSearchParams } from "./navigation";
import { usePolling } from "./polling";

export type DirectoryPlace = {
  id: string;
  parent_id: string | null;
  branch: string;
  name_bn: string | null;
  name_en: string | null;
  kind: string;
  source_url: string;
  review_status: string;
  reportable: boolean;
  location_id: string | null;
  children_count: number;
  ancestors: { id: string; name: string; kind: string }[];
  census_year: number | null;
  pdf_page_claimed: number | null;
  bbs_code_segments: string | null;
};
type Summary = {
  available: boolean;
  counts: Record<string, number>;
  sources: { id: string; url: string; title: string; scope: string }[];
};
const labels: Record<string, string> = {
  division: "বিভাগ",
  district: "জেলা",
  upazila: "উপজেলা",
  city_corporation: "সিটি কর্পোরেশন",
  union: "ইউনিয়ন",
  ward: "ওয়ার্ড",
  census_thana: "জনশুমারির থানা",
  ward_segment: "জনশুমারির ওয়ার্ড অংশ",
  mauza_segment: "মৌজা / মহল্লার অংশ",
  mahalla: "মহল্লা",
  village: "গ্রাম",
  municipality: "পৌরসভা",
  cantonment: "ক্যান্টনমেন্ট",
};
const number = (value: number) => formatNumber(value);
export function AreaDirectory() {
  const t = useTranslations();
  const placeLabel = usePlaceLabel();
  const name = (place: DirectoryPlace) =>
    placeLabel(place.name_bn, place.name_en) || t("এলাকা");
  const [params, setParams] = useSearchParams();
  const branch = ["portal", "census2022"].includes(params.get("branch") || "")
    ? params.get("branch")!
    : "all";
  const parent = params.get("parent") || "";
  const search = params.get("search") || "";
  const kind = params.get("kind") || "";
  const requested = Number(params.get("page") || 1);
  const page =
    Number.isSafeInteger(requested) && requested >= 1 ? requested : 1;
  const [ready, setReady] = useState(false);
  const [query, setQuery] = useState(search);
  const [composing, setComposing] = useState(false);
  const [data, setData] = useState<Page<DirectoryPlace> | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [current, setCurrent] = useState<DirectoryPlace | null>(null);
  const [error, setError] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadedKey, setLoadedKey] = useState("");
  const [attempt, setAttempt] = useState(0);
  const revision = usePageRevision();
  const requestKey = JSON.stringify([
    branch,
    parent,
    search,
    kind,
    page,
    attempt,
  ]);
  const input = useRef<HTMLInputElement>(null);
  const results = useRef<HTMLDivElement>(null);
  const browsing = !search && !parent && !kind;
  const typing = query.trim() !== search;
  const busy = loading || typing || composing || loadedKey !== requestKey;
  useEffect(() => setReady(true), []);
  useEffect(() => setQuery(search), [search]);
  useEffect(() => {
    if (!typing || composing) return;
    const timer = setTimeout(() => {
      setParams(
        {
          branch,
          ...(query.trim() ? { search: query.trim() } : {}),
          ...(kind ? { kind } : {}),
        },
        { replace: true },
      );
    }, 300);
    return () => clearTimeout(timer);
  }, [query, branch, kind, typing, composing, setParams]);
  useEffect(() => {
    const controller = new AbortController();
    setSummary(null);
    api<Summary>("/api/directory/summary", { signal: controller.signal })
      .then((result) => {
        if (!controller.signal.aborted) setSummary(result);
      })
      .catch(() => {}); // The required list request below owns visible error/retry.
    return () => controller.abort();
  }, [attempt, revision]);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setData(null);
    setCurrent(null);
    setError(0);
    const queryParams = new URLSearchParams({
      branch: browsing ? (branch === "census2022" ? branch : "portal") : branch,
      page: String(page),
      page_size: "12",
    });
    if (search) queryParams.set("search", search);
    if (parent) queryParams.set("parent_id", parent);
    if (kind) queryParams.set("kind", kind);
    else if (browsing) queryParams.set("kind", "district");
    Promise.all([
      api<Page<DirectoryPlace>>(`/api/directory?${queryParams}`, {
        signal: controller.signal,
      }),
      parent
        ? api<DirectoryPlace>(`/api/directory/${parent}`, {
            signal: controller.signal,
          })
        : Promise.resolve(null),
    ])
      .then(([result, node]) => {
        if (!controller.signal.aborted) {
          setData(result);
          setCurrent(node);
        }
      })
      .catch((failure) => {
        if (!controller.signal.aborted)
          setError(failure instanceof ApiError ? failure.status : 503);
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
          setLoadedKey(requestKey);
        }
      });
    return () => controller.abort();
  }, [
    branch,
    parent,
    search,
    kind,
    page,
    attempt,
    revision,
    browsing,
    requestKey,
  ]);
  function searchFor(value: string) {
    setQuery(value);
    setParams({
      branch: "all",
      ...(value.trim() ? { search: value.trim() } : {}),
    });
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    setParams({
      branch,
      ...(query.trim() ? { search: query.trim() } : {}),
      ...(kind ? { kind } : {}),
    });
  }
  function browse(id: string, source: string) {
    // Let the URL update clear the query so a pending debounce cannot drop the parent.
    setParams({ branch: source, parent: id });
  }
  function changePage(nextPage: number) {
    setParams((old) => {
      const next = new URLSearchParams(old);
      next.set("page", String(nextPage));
      return next;
    });
    results.current?.focus();
  }
  return (
    <div className="area-explorer">
      <PageBanner className="explorer-hero" aria-labelledby="explorer-title">
        <div className="explorer-hero-copy">
          <span className="explorer-eyebrow">
            <LuMapPin aria-hidden="true" />
            {t(" সিলেট বিভাগ")}
          </span>
          <PageHeading id="explorer-title">
            {t("আপনার এলাকা খুঁজে নিন")}
          </PageHeading>
        </div>
      </PageBanner>
      <section
        className="explorer-search-panel"
        aria-label={t("এলাকা অনুসন্ধান")}
      >
        <form
          className="explorer-search"
          role="search"
          aria-busy={!ready}
          onSubmit={submit}
        >
          <label htmlFor="directory-query">{t("কোন এলাকা খুঁজছেন?")}</label>
          <div className="explorer-input-row">
            <LuSearch aria-hidden="true" />
            <input
              id="directory-query"
              disabled={!ready}
              ref={input}
              value={query}
              maxLength={100}
              autoComplete="off"
              placeholder={t("যেমন: আম্বরখানা, বালাগঞ্জ, সিলেট…")}
              aria-describedby="directory-search-hint"
              aria-controls="directory-results"
              onChange={(event) => setQuery(event.target.value)}
              onCompositionStart={() => setComposing(true)}
              onCompositionEnd={() => setComposing(false)}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  searchFor("");
                  input.current?.focus();
                }
                if (event.key === "ArrowDown" && !busy) {
                  event.preventDefault();
                  results.current
                    ?.querySelector<HTMLElement>("button, a, summary")
                    ?.focus();
                }
              }}
            />
            {query && (
              <button
                type="button"
                className="explorer-clear"
                aria-label={t("অনুসন্ধান মুছুন")}
                onClick={() => {
                  searchFor("");
                  input.current?.focus();
                }}
              >
                <LuX aria-hidden="true" />
              </button>
            )}
            <Button
              className="btn-primary"
              type="submit"
              disabled={!ready}
              aria-label={t("খুঁজুন")}
            >
              <LuSearch aria-hidden="true" />
              <span>{t("খুঁজুন")}</span>
            </Button>
          </div>
          <p id="directory-search-hint">
            {t(
              "বাংলা বা ইংরেজিতে লিখুন—টাইপ করলেই ফল দেখাবে। একই নাম হলে জেলা ও উপজেলার পরিচয় মিলিয়ে নিন।",
            )}
          </p>
        </form>
        <div className="explorer-quick">
          <span>{t("খুঁজে দেখুন")}</span>
          {["আম্বরখানা", "বালাগঞ্জ", "সিলেট সিটি", "মৌলভীবাজার"].map((term) => (
            <button
              disabled={!ready}
              key={term}
              type="button"
              onClick={() => searchFor(term)}
            >
              {t(term)}
              <LuArrowRight aria-hidden="true" />
            </button>
          ))}
        </div>
      </section>
      <div className="explorer-content">
        <section className="explorer-main">
          <div className="explorer-filters">
            <div
              className="explorer-tabs"
              role="group"
              aria-label={t("তালিকার ধরন")}
            >
              {[
                ["all", t("সব এলাকা")],
                ["portal", t("বর্তমান প্রশাসনিক")],
                ["census2022", t("গ্রাম ও মহল্লা · ২০২২")],
              ].map(([value, label]) => (
                <button
                  key={value}
                  disabled={!ready}
                  aria-pressed={branch === value}
                  onClick={() => {
                    setParams({
                      branch: value,
                      ...(query.trim() ? { search: query.trim() } : {}),
                    });
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
            <label className="explorer-kind">
              {t("ধরন")}
              <select
                disabled={!ready}
                aria-label={t("ধরন")}
                value={kind}
                onChange={(event) =>
                  setParams({
                    branch,
                    ...(search ? { search } : {}),
                    ...(parent ? { parent } : {}),
                    ...(event.target.value ? { kind: event.target.value } : {}),
                  })
                }
              >
                <option value="">{t("সব ধরন")}</option>
                {Object.entries(labels)
                  .filter(
                    ([value]) =>
                      branch !== "portal" ||
                      [
                        "division",
                        "district",
                        "upazila",
                        "city_corporation",
                        "union",
                        "ward",
                      ].includes(value),
                  )
                  .filter(
                    ([value]) =>
                      branch !== "census2022" ||
                      !["division", "ward"].includes(value),
                  )
                  .map(([value, label]) => (
                    <option key={value} value={value}>
                      {t(label)}
                    </option>
                  ))}
              </select>
            </label>
          </div>
          {current && (
            <nav
              className="explorer-breadcrumb"
              aria-label={t("তালিকার পূর্বসূরি")}
            >
              <button onClick={() => searchFor("")}>{t("সব জেলা")}</button>
              {current.ancestors.map((node) => (
                <span key={node.id}>
                  <LuChevronRight aria-hidden="true" />
                  <button onClick={() => browse(node.id, current.branch)}>
                    {placeLabel(node.name)}
                  </button>
                </span>
              ))}
              <span>
                <LuChevronRight aria-hidden="true" />
                {name(current)}
              </span>
            </nav>
          )}
          {branch === "census2022" && (
            <p className="explorer-note directory-warning">
              <LuInfo aria-hidden="true" />
              <span>
                {t(
                  "২০২২ সালের এলাকার পরিচয়। বর্তমান রিপোর্টের এলাকা নয়; সীমানা ও প্রতিটি মূল পৃষ্ঠার মিল যাচাই বাকি।",
                )}
              </span>
            </p>
          )}
          <div
            id="directory-results"
            ref={results}
            tabIndex={-1}
            aria-busy={busy}
          >
            <div className="explorer-results-heading">
              <SectionHeading>
                {current
                  ? t("{0}-এর অন্তর্গত এলাকা", name(current))
                  : browsing
                    ? t("জেলা থেকে শুরু করুন")
                    : search
                      ? t("“{0}” এর ফলাফল", search)
                      : t("এলাকার তালিকা")}
              </SectionHeading>
              <span role="status">
                {busy
                  ? t("খোঁজা হচ্ছে…")
                  : error
                    ? ""
                    : data
                      ? t("{0}টি ফল", number(data.total))
                      : ""}
              </span>
            </div>
            {busy ? (
              <div
                className="explorer-skeletons"
                aria-label={t("এলাকা লোড হচ্ছে")}
              >
                {[0, 1, 2, 3].map((key) => (
                  <div key={key}>
                    <span />
                    <span />
                    <span />
                  </div>
                ))}
              </div>
            ) : error ? (
              <div className="explorer-error" role="alert">
                <LuRefreshCw aria-hidden="true" />
                <h3>{t("এলাকার তালিকায় সংযোগ হচ্ছে না")}</h3>
                <p>
                  {[404, 422].includes(error)
                    ? t(
                        "ওয়েবসাইট ও এলাকার সেবা একই সংস্করণে চলছে না। সেবা হালনাগাদ হলে এখানে আবার চেষ্টা করুন।",
                      )
                    : t(
                        "এই মুহূর্তে এলাকার তথ্য আনা যায়নি। একটু পরে আবার চেষ্টা করুন; আপনার লেখা নাম রাখা আছে।",
                      )}
                </p>
                <Button
                  className="btn-primary"
                  onClick={() => setAttempt((old) => old + 1)}
                >
                  {t("আবার চেষ্টা করুন")}
                </Button>
                <Link to="/help">{t("সহায়তা দেখুন")}</Link>
              </div>
            ) : data?.items.length ? (
              <ul className="directory-results explorer-cards">
                {data.items.map((place) => (
                  <li className="explorer-card" key={place.id}>
                    <div className="explorer-card-top">
                      <span className="explorer-place-icon">
                        <LuMapPin aria-hidden="true" />
                      </span>
                      <span
                        className={`explorer-status ${place.branch === "census2022" ? "historical" : place.reportable ? "checked" : "pending"}`}
                      >
                        {place.branch === "census2022" ? (
                          t("২০২২ সালের তালিকা")
                        ) : place.reportable ? (
                          <>
                            <LuCircleCheck aria-hidden="true" />
                            {t(" প্রশাসনিক পরিচয় যাচাইকৃত")}
                          </>
                        ) : (
                          t("পরিচয় যাচাই বাকি")
                        )}
                      </span>
                    </div>
                    <h3>{name(place)}</h3>
                    <span className="explorer-type">
                      {t(labels[place.kind]) || uiLabel(place.kind, t)}
                      {place.name_bn &&
                      place.name_en &&
                      place.name_bn !== place.name_en
                        ? ` · ${place.name_en}`
                        : ""}
                    </span>
                    <p className="explorer-path">
                      {place.ancestors.map((node) => node.name).join(" › ") ||
                        t("সিলেট বিভাগের তালিকা")}
                    </p>
                    {place.branch === "census2022" && (
                      <p className="explorer-card-note">
                        {t(
                          "ঐতিহাসিক এলাকার পরিচয়; বর্তমান বিদ্যুৎ রিপোর্টের সঙ্গে যুক্ত নয়।",
                        )}
                      </p>
                    )}
                    <div className="explorer-card-actions">
                      {place.children_count > 0 && (
                        <Button
                          className="btn-sm btn-outline"
                          onClick={() => browse(place.id, place.branch)}
                        >
                          {t("উপ-এলাকা (")}
                          {number(place.children_count)})
                          <LuArrowRight aria-hidden="true" />
                        </Button>
                      )}
                      {place.reportable && place.location_id && (
                        <Link
                          className="explorer-power-link"
                          to={`/?location_id=${place.location_id}`}
                        >
                          {t("বিদ্যুৎ তথ্য দেখুন")}
                          <LuArrowRight aria-hidden="true" />
                        </Link>
                      )}
                    </div>
                    <details className="explorer-source">
                      <summary>{t("পরিচয় ও মূল উৎস")}</summary>
                      <p>
                        {place.branch === "census2022"
                          ? t(
                              "জনশুমারি ২০২২ · উৎস নথির পৃষ্ঠা {0}। প্রতিটি পৃষ্ঠার সঙ্গে মিল পুনরায় যাচাই করা হয়নি।",
                              place.pdf_page_claimed,
                            )
                          : place.reportable
                            ? t(
                                "এই নাম সরকারি উৎসের সঙ্গে মিলেছে। প্রশাসনিক পরিচয় থেকে বিদ্যুৎ সরবরাহের সীমানা নির্ধারণ করা হয় না।",
                              )
                            : t(
                                "মূল তালিকায় এই নাম আছে; বর্তমান প্রশাসনিক পরিচয় যাচাই বাকি থাকায় রিপোর্ট দেওয়া যাবে না।",
                              )}
                      </p>
                      <a
                        href={place.source_url}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {place.branch === "census2022"
                          ? t("জনশুমারির মূল নথি")
                          : t("সরকারি উৎস খুলুন")}
                        <LuExternalLink aria-hidden="true" />
                      </a>
                    </details>
                    {place.reportable && place.location_id && (
                      <FeederDetails locationId={place.location_id} />
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <div className="explorer-empty">
                <LuSearch aria-hidden="true" />
                <h3>
                  {summary?.available === false
                    ? t("এলাকার তালিকা এখনো যুক্ত হয়নি")
                    : t("এই অনুসন্ধানে এলাকা পাওয়া যায়নি")}
                </h3>
                <p>
                  {summary?.available === false
                    ? t(
                        "এই মুহূর্তে এলাকার পূর্ণ তালিকা প্রস্তুত হচ্ছে। একটু পরে আবার দেখুন অথবা মূল পাতা থেকে এলাকা খুঁজুন।",
                      )
                    : t(
                        "নামের ছোট অংশ লিখুন বা বাংলা ও ইংরেজি বানান বদলে দেখুন। সব গ্রামের বাংলা নাম এবং সব জেলার গ্রামের তথ্য এখনো নেই।",
                      )}
                </p>
                <Button className="btn-outline" onClick={() => searchFor("")}>
                  {t("সব জেলার তালিকা দেখুন")}
                </Button>
              </div>
            )}
            {!busy && !error && data && data.total > 12 && (
              <nav className="explorer-pager" aria-label={t("ফলাফলের পৃষ্ঠা")}>
                <Button
                  className="btn-outline btn-sm"
                  disabled={page <= 1}
                  onClick={() => changePage(page - 1)}
                >
                  <LuArrowLeft aria-hidden="true" />
                  {t("আগের পৃষ্ঠা")}
                </Button>
                <span>
                  {number(page)} / {number(Math.ceil(data.total / 12))}
                </span>
                <Button
                  className="btn-outline btn-sm"
                  disabled={page * 12 >= data.total}
                  onClick={() => changePage(page + 1)}
                >
                  {t("পরের পৃষ্ঠা")}
                  <LuArrowRight aria-hidden="true" />
                </Button>
              </nav>
            )}
          </div>
        </section>
        <aside
          className="explorer-guide"
          aria-label={t("এলাকা খোঁজার সহায়তা")}
        >
          <span className="explorer-guide-icon">
            <LuLayers aria-hidden="true" />
          </span>
          <SectionHeading>{t("ঠিক এলাকাটি চিনবেন কীভাবে?")}</SectionHeading>
          <ol>
            <li>
              <strong>{t("নাম লিখুন")}</strong>
              <p>{t("পুরো নাম না জানলে নামের অংশ দিয়েও খুঁজতে পারেন।")}</p>
            </li>
            <li>
              <strong>{t("পরিচয় মিলিয়ে নিন")}</strong>
              <p>
                {t("একই নামের এলাকা থাকতে পারে। জেলা, উপজেলা ও ইউনিয়ন দেখুন।")}
              </p>
            </li>
            <li>
              <strong>{t("তথ্য দেখুন")}</strong>
              <p>
                {t(
                  "যাচাইকৃত প্রশাসনিক এলাকার বিদ্যুৎ তথ্য খুলুন। নিজের সংযোগের রিপোর্ট দিতে প্রবেশ করুন।",
                )}
              </p>
            </li>
          </ol>
          <div className="explorer-coverage">
            <LuInfo aria-hidden="true" />
            <p>
              {t(
                "গ্রাম ও মহল্লার ঐতিহাসিক তালিকা সিলেট জেলার। হবিগঞ্জ, মৌলভীবাজার ও সুনামগঞ্জের গ্রামের পূর্ণ তালিকা এখনো নেই।",
              )}
            </p>
          </div>
          <Link to="/help">
            {t("ব্যবহার নির্দেশনা")}
            <LuArrowRight aria-hidden="true" />
          </Link>
        </aside>
      </div>
      {summary?.available && (
        <details className="explorer-provenance">
          <summary>
            <LuCircleCheck aria-hidden="true" />
            {t(" তথ্যের উৎস ও যাচাইয়ের সীমা")}{" "}
            <span>
              {number(summary.sources.length)}
              {t("টি উৎস")}
            </span>
          </summary>
          <p>
            {number(summary.counts.portal || 0)}
            {t("টি প্রশাসনিক রেকর্ড এবং আলাদা ২০২২ সালের ")}
            {number(summary.counts.census2022 || 0)}
            {t(
              "টি ঐতিহাসিক রেকর্ড। এগুলো যোগ করে স্বতন্ত্র এলাকার মোট সংখ্যা ধরা যাবে না। ২০২২-এর তালিকায় কিছু বাংলা বানান শুধু খোঁজার সুবিধার জন্য যুক্ত। নাম পাওয়া মানেই বিদ্যুতের বর্তমান অবস্থা জানা নয়।",
            )}
          </p>
          <ul>
            {summary.sources.map((source) => (
              <li key={source.id}>
                <a href={source.url} target="_blank" rel="noopener noreferrer">
                  {source.title}
                  <LuExternalLink aria-hidden="true" />
                </a>
                <small>{source.scope}</small>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

type ReviewedFeeder = {
  id: string;
  feeder_name: string;
  office_name: string;
  coverage_description: string;
  source_url: string;
  verified_at: string;
};

function FeederDetails({ locationId }: { locationId: string }) {
  const { locale } = useLanguage();
  const copy = (bn: string, en: string) => (locale === "bn" ? bn : en);
  const [open, setOpen] = useState(false);
  const feeders = usePolling<ReviewedFeeder[]>(
    open ? `/api/locations/${encodeURIComponent(locationId)}/feeders` : null,
    "public",
  );
  return (
    <details
      className="explorer-source"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>{copy("ফিডারের তথ্য", "Feeder information")}</summary>
      {open && (
        <>
          {feeders.loading ? (
            <p role="status">
              {copy("ফিডারের তথ্য খোঁজা হচ্ছে…", "Loading feeders…")}
            </p>
          ) : feeders.error || feeders.stale ? (
            <>
              <p role="status">
                {copy(
                  "ফিডারের তথ্য যাচাই করা যায়নি।",
                  "Feeder information could not be checked.",
                )}
              </p>
              <Button
                type="button"
                className="btn-sm btn-outline"
                onClick={() => void feeders.refresh()}
              >
                {copy("আবার চেষ্টা করুন", "Retry")}
              </Button>
            </>
          ) : feeders.data?.length ? (
            <ul>
              {feeders.data.map((feeder) => (
                <li key={feeder.id}>
                  <strong>{feeder.feeder_name}</strong>
                  <p>
                    {feeder.office_name} · {feeder.coverage_description}
                  </p>
                  <p>
                    {copy("যাচাই হয়েছে", "Reviewed")} ·{" "}
                    <time dateTime={feeder.verified_at}>
                      {shortTime(feeder.verified_at)}
                    </time>
                  </p>
                  <a href={feeder.source_url} target="_blank" rel="noreferrer">
                    {copy("মূল উৎস", "Original source")}
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <p>
              {copy(
                "ফিডার যাচাই বাকি। ওয়ার্ডের নাম দিয়ে ফিডার ধরে নেওয়া যায় না।",
                "Feeder verification is pending. A ward name alone does not identify its feeder.",
              )}
            </p>
          )}
        </>
      )}
    </details>
  );
}
