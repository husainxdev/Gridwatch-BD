import { usePlaceLabel, useTranslations } from "../language";
import { formatNumber } from "../bangla";
import { Field, TextInput, Button, Select, ExternalLinkIcon } from "./ui";
import { useEffect, useId, useRef, useState } from "react";
import { LuArrowRight, LuCheck, LuMapPin, LuSearch, LuX } from "../icons";
import { Link } from "../navigation";
import type { DirectoryPlace } from "../AreaDirectory";
import { api, shortTime, type Location, type Page } from "../client";

export function LocationPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (id: string, location?: Location) => void;
}) {
  const placeLabel = usePlaceLabel();
  const t = useTranslations();
  const hint = useId();
  const input = useRef<HTMLInputElement>(null);
  const resultList = useRef<HTMLUListElement>(null);
  const ticket = useRef(0);
  const choiceRequest = useRef<AbortController | null>(null);
  const emitted = useRef<string | null>(null);
  const [chain, setChain] = useState<Location[]>([]);
  const [children, setChildren] = useState<Location[]>([]);
  const [featured, setFeatured] = useState<Location[]>([]);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Location[]>([]);
  const [historical, setHistorical] = useState<DirectoryPlace[]>([]);
  const [historicalError, setHistoricalError] = useState(false);
  const [browseError, setBrowseError] = useState("");
  const [searchError, setSearchError] = useState("");
  const [choiceError, setChoiceError] = useState("");
  const [loading, setLoading] = useState(true);
  const [searchLoading, setSearchLoading] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState({ parent: "", page: 1 });
  const parent = chain.at(-1)?.id || "";
  const page = pages.parent === parent ? pages.page : 1;
  const term = query.normalize("NFKC").trim();
  const selected = chain.at(-1);
  const wardList =
    children.length > 0 && children.every((node) => node.kind === "ward");

  useEffect(() => {
    const controller = new AbortController();
    api<Page<Location>>(
      "/api/locations?kind=city_corporation&status=verified&page_size=4",
      { signal: controller.signal },
    )
      .then((data) => {
        if (!controller.signal.aborted) setFeatured(data.items);
      })
      .catch(() => {}); // Optional shortcuts; the actual browse request has an explicit error/retry.
    return () => controller.abort();
  }, [attempt]);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setBrowseError("");
    api<Page<Location>>(
      parent
        ? `/api/locations/${parent}/children?page_size=100&page=${page}`
        : `/api/locations?roots_only=true&page_size=100&page=${page}`,
      { signal: controller.signal },
    )
      .then((data) => {
        if (!controller.signal.aborted) {
          setChildren(data.items);
          setTotal(data.total);
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted) setBrowseError(error.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [parent, page, attempt]);
  useEffect(() => {
    const controller = new AbortController();
    setSearchError("");
    setResults([]);
    if (!term) {
      setSearchLoading(false);
      return () => controller.abort();
    }
    setSearchLoading(true);
    const timer = setTimeout(() => {
      api<Page<Location>>(
        `/api/locations?search=${encodeURIComponent(term)}&page_size=20`,
        { signal: controller.signal },
      )
        .then((data) => {
          if (!controller.signal.aborted) setResults(data.items);
        })
        .catch((error) => {
          if (!controller.signal.aborted) setSearchError(error.message);
        })
        .finally(() => {
          if (!controller.signal.aborted) setSearchLoading(false);
        });
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [term, attempt]);
  useEffect(() => {
    const controller = new AbortController();
    setHistorical([]);
    setHistoricalError(false);
    if (!term) return () => controller.abort();
    const timer = setTimeout(() => {
      api<Page<DirectoryPlace>>(
        `/api/directory?branch=census2022&search=${encodeURIComponent(term)}&page_size=3`,
        { signal: controller.signal },
      )
        .then((data) => {
          if (!controller.signal.aborted) setHistorical(data.items);
        })
        .catch(() => {
          if (!controller.signal.aborted) setHistoricalError(true);
        });
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [term, attempt]);
  useEffect(() => {
    if (!value) {
      // Preserve deliberate browsing through an unverified parent, while an
      // external reset of a previously selected area really clears its children.
      if (emitted.current !== "") setChain([]);
      return;
    }
    const controller = new AbortController();
    setChoiceError("");
    Promise.all([
      api<Location>(`/api/locations/${value}`, { signal: controller.signal }),
      api<{ items: Location[] }>(`/api/locations/${value}/ancestors`, {
        signal: controller.signal,
      }),
    ])
      .then(([node, ancestors]) => {
        if (!controller.signal.aborted) setChain([...ancestors.items, node]);
      })
      .catch((error) => {
        if (!controller.signal.aborted) setChoiceError(error.message);
      });
    return () => controller.abort();
  }, [value, attempt]);
  useEffect(
    () => () => {
      ticket.current++;
      choiceRequest.current?.abort();
    },
    [],
  );

  function emit(node: Location | null, nextChain: Location[]) {
    ticket.current++;
    choiceRequest.current?.abort();
    setChoosing(false);
    setChoiceError("");
    setChain(nextChain);
    const id = node?.verification_status === "verified" ? node.id : "";
    emitted.current = id;
    onChange(id, node ?? undefined);
    setQuery("");
  }
  async function resolve(node: Location) {
    choiceRequest.current?.abort();
    const controller = new AbortController();
    choiceRequest.current = controller;
    const current = ++ticket.current;
    setChoosing(true);
    setChoiceError("");
    try {
      const ancestors = await api<{ items: Location[] }>(
        `/api/locations/${node.id}/ancestors`,
        { signal: controller.signal },
      );
      if (current === ticket.current && !controller.signal.aborted) {
        emit(node, [...ancestors.items, node]);
      }
    } catch (error) {
      if (current === ticket.current && !controller.signal.aborted)
        setChoiceError((error as Error).message);
    } finally {
      if (current === ticket.current) setChoosing(false);
    }
  }
  function editQuery(next: string) {
    ticket.current++;
    choiceRequest.current?.abort();
    setChoosing(false);
    setChoiceError("");
    setResults([]);
    setQuery(next);
  }
  const error = term ? searchError || choiceError : browseError || choiceError;
  const searchControl = (
    <Field className="location-search-label">
      {t("এলাকার নাম খুঁজুন")}
      <span className="location-search-input">
        <LuSearch aria-hidden="true" />
        <TextInput
          ref={input}
          className="input-bordered"
          value={query}
          onChange={(event) => editQuery(event.target.value)}
          placeholder={t("যেমন সিলেট, ওয়ার্ড ১")}
          aria-describedby={hint}
          maxLength={100}
          autoComplete="off"
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") {
              event.preventDefault();
              resultList.current
                ?.querySelector<HTMLButtonElement>("button")
                ?.focus();
            }
            if (event.key === "Escape") editQuery("");
          }}
        />
        {query && (
          <Button
            type="button"
            className="btn-ghost"
            aria-label={t("অনুসন্ধান মুছুন")}
            tabIndex={-1}
            onClick={() => {
              editQuery("");
              input.current?.focus();
            }}
          >
            <LuX aria-hidden="true" />
          </Button>
        )}
      </span>
    </Field>
  );
  return (
    <div className="location-finder">
      {searchControl}
      <p id={hint} className="hint finder-hint">
        {t(
          "বাংলা বা ইংরেজি নাম লিখুন। ফলাফলে সিটি ও ওয়ার্ডের পরিচয় মিলিয়ে নিন।",
        )}
      </p>
      {term && (
        <>
          <p className="search-feedback" role="status">
            {searchLoading
              ? t("এলাকা খোঁজা হচ্ছে…")
              : error
                ? t("অনুসন্ধান সম্পন্ন হয়নি। আবার চেষ্টা করুন।")
                : results.length
                  ? t(
                      "{0}টি ফলাফল · বেছে নিতে ক্লিক করুন বা ট্যাব কী চাপুন",
                      formatNumber(results.length),
                    )
                  : t(
                      "বর্তমান প্রশাসনিক তালিকায় এই নামে এলাকা নেই। গ্রাম ও মহল্লার ফল নিচে দেখুন, অথবা নামের অংশ দিয়ে খুঁজুন।",
                    )}
          </p>
          {results.length > 0 && (
            <ul
              className="location-search-results"
              ref={resultList}
              onKeyDown={(event) => {
                const buttons = [
                  ...event.currentTarget.querySelectorAll<HTMLButtonElement>(
                    "button",
                  ),
                ];
                const index = buttons.indexOf(
                  document.activeElement as HTMLButtonElement,
                );
                if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                  event.preventDefault();
                  buttons[
                    (index +
                      (event.key === "ArrowDown" ? 1 : -1) +
                      buttons.length) %
                      buttons.length
                  ]?.focus();
                }
                if (event.key === "Escape") {
                  editQuery("");
                  input.current?.focus();
                }
              }}
            >
              {results.map((node) => (
                <li key={node.id}>
                  <button
                    type="button"
                    className="location-result"
                    disabled={choosing}
                    onClick={() => void resolve(node)}
                  >
                    <LuMapPin aria-hidden="true" />
                    <span>
                      <span className="result-path">
                        {node.ancestor_names?.length
                          ? node.ancestor_names
                              .map((name) => placeLabel(name))
                              .join(" / ") + " / "
                          : ""}
                        {placeLabel(node.name_bn, node.name_en)}
                      </span>
                      <small>
                        {!node.name_bn && node.name_en
                          ? placeLabel(node.name_en) + " · "
                          : ""}
                        {t(locationKind(node.kind))}
                        {node.verification_status !== "verified"
                          ? t(" · যাচাই বাকি")
                          : ""}
                      </small>
                    </span>
                    <LuArrowRight aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {term && historical.length > 0 && (
        <section
          className="finder-historical"
          aria-label={t("গ্রাম ও মহল্লার পরিচয়")}
        >
          <h3>{t("গ্রাম ও মহল্লার তালিকায় পাওয়া গেছে")}</h3>
          <p>
            {t(
              "২০২২ সালের পরিচয়। বর্তমান বিদ্যুৎ রিপোর্ট দেওয়ার এলাকা হিসেবে যাচাই করা হয়নি।",
            )}
          </p>
          <ul>
            {historical.map((place) => (
              <li key={place.id}>
                <Link
                  to={`/areas?branch=census2022&search=${encodeURIComponent(place.name_en || place.name_bn || term)}`}
                >
                  <LuMapPin aria-hidden="true" />
                  <span>
                    <strong>{placeLabel(place.name_bn, place.name_en)}</strong>
                    <small>
                      {place.ancestors.map((node) => node.name).join(" › ")}
                    </small>
                  </span>
                  <LuArrowRight aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {term && !searchLoading && !searchError && (
        <Link
          className="directory-discovery"
          to={`/areas?search=${encodeURIComponent(term)}`}
        >
          <span>
            {historicalError
              ? t("গ্রাম ও মহল্লার সেবায় সংযোগ হয়নি।")
              : t("আরও এলাকা ও পরিচয় দেখুন।")}{" "}
            {t("সব তালিকায় খুঁজুন")}
          </span>
          <LuArrowRight aria-hidden="true" />
        </Link>
      )}
      {error && (
        <div className="alert alert-error" role="alert">
          <span>{t(error)}</span>
          <Button
            type="button"
            className="btn-sm"
            onClick={() => {
              setAttempt((old) => old + 1);
            }}
          >
            {t("এলাকা আবার লোড করুন")}
          </Button>
        </div>
      )}
      {choosing && (
        <p role="status">{t("এলাকার পরিচয় মিলিয়ে নেওয়া হচ্ছে…")}</p>
      )}
      {!parent && featured.length > 0 && (
        <div className="featured-places">
          <span>{t("সরাসরি বাছুন")}</span>
          {featured.map((node) => (
            <Button
              key={node.id}
              type="button"
              className="btn-outline"
              disabled={choosing}
              onClick={() => void resolve(node)}
            >
              <LuMapPin aria-hidden="true" />
              {placeLabel(node.name_bn, node.name_en)}
              <LuArrowRight aria-hidden="true" />
            </Button>
          ))}
        </div>
      )}
      {chain.length > 0 && (
        <nav
          aria-label={t("এলাকার পূর্বসূরি")}
          className="inline-actions location-breadcrumb"
        >
          <Button
            type="button"
            className="btn-sm"
            onClick={() => emit(null, [])}
          >
            {t("শুরু")}
          </Button>
          {chain.map((node, index) => (
            <Button
              key={node.id}
              type="button"
              className="btn-sm"
              aria-current={node.id === parent ? "location" : undefined}
              onClick={() => emit(node, chain.slice(0, index + 1))}
            >
              {placeLabel(node.name_bn, node.name_en)}
            </Button>
          ))}
        </nav>
      )}
      {loading && (
        <p role="status" className="finder-loading">
          {t("এলাকার তালিকা লোড হচ্ছে…")}
        </p>
      )}
      {!wardList && (loading || children.length > 0) && (
        <Field>
          {parent ? t("পরের প্রশাসনিক স্তর") : t("বিভাগ")}
          <Select
            aria-label={parent ? t("পরের প্রশাসনিক স্তর") : t("বিভাগ")}
            className="select-bordered"
            value=""
            disabled={loading}
            onChange={(event) => {
              const node = children.find(
                (row) => row.id === event.target.value,
              );
              if (node) emit(node, [...chain, node]);
            }}
          >
            <option value="">
              {loading ? t("লোড হচ্ছে…") : t("এলাকা বাছুন")}
            </option>
            {children.map((node) => (
              <option key={node.id} value={node.id}>
                {placeLabel(node.name_bn, node.name_en)} ·{" "}
                {t(locationKind(node.kind))}
              </option>
            ))}
          </Select>
        </Field>
      )}
      {!loading && wardList && (
        <section className="ward-options" aria-label={t("ওয়ার্ড বাছুন")}>
          <h3>
            {t("আপনার ওয়ার্ড বেছে নিন ")}
            <span>
              {formatNumber(total)}
              {t("টি ওয়ার্ড")}
            </span>
          </h3>
          <div className="ward-grid">
            {children.map((node) => (
              <Button
                type="button"
                className="btn-outline"
                key={node.id}
                aria-pressed={value === node.id}
                onClick={() => emit(node, [...chain, node])}
              >
                {placeLabel(node.name_bn, node.name_en)}
              </Button>
            ))}
          </div>
          <p className="hint">
            {t(
              "ওয়ার্ডের প্রশাসনিক পরিচয় দেখানো হচ্ছে। এখান থেকে বিদ্যুতের ফিডার বা সরবরাহের অবস্থা অনুমান করা হয় না।",
            )}
          </p>
        </section>
      )}
      {selected && value && (
        <div className="chosen-location">
          <LuCheck aria-hidden="true" />
          <div>
            <strong>
              {t("নির্বাচিত: ")}
              {placeLabel(selected.name_bn, selected.name_en)}
            </strong>
            {selected.source_url && (
              <small>
                {t("প্রশাসনিক পরিচয়:")}{" "}
                <a
                  href={selected.source_url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {t("মূল উৎস ")}
                  <ExternalLinkIcon />
                </a>
                {selected.verified_at
                  ? t(" · যাচাই {0}", shortTime(selected.verified_at))
                  : ""}
              </small>
            )}
          </div>
        </div>
      )}
      {chain.length > 0 && !value && (
        <p className="hint">
          {t("এই ধাপটি যাচাইকৃত নয়। নিচের যাচাইকৃত এলাকা বেছে রিপোর্ট দিন।")}
        </p>
      )}
      {!loading && !term && !children.length && !browseError && !parent && (
        <p className="location-empty" role="status">
          {t(
            "এখনো কোনো এলাকা প্রকাশিত হয়নি। যাচাই করে এলাকা যোগ হলে এখানে খুঁজে পাবেন।",
          )}
        </p>
      )}
      <Link
        className="directory-discovery"
        to={
          term
            ? `/areas?branch=census2022&search=${encodeURIComponent(term)}`
            : "/areas"
        }
      >
        <span>{t("উপজেলা, ইউনিয়ন, গ্রাম ও মহল্লার বড় তালিকা খুঁজুন")}</span>
        <LuArrowRight aria-hidden="true" />
      </Link>
      {total > 100 && (
        <div className="inline-actions">
          <Button
            type="button"
            className="btn-sm"
            disabled={page <= 1 || loading}
            onClick={() => setPages({ parent, page: page - 1 })}
          >
            {t("পূর্ববর্তী")}
          </Button>
          <Button
            type="button"
            className="btn-sm"
            disabled={page * 100 >= total || loading}
            onClick={() => setPages({ parent, page: page + 1 })}
          >
            {t("পরবর্তী")}
          </Button>
        </div>
      )}
    </div>
  );
}
function locationKind(kind: string) {
  return (
    (
      {
        division: "বিভাগ",
        district: "জেলা",
        city_corporation: "সিটি কর্পোরেশন",
        upazila: "উপজেলা",
        ward: "ওয়ার্ড",
        union: "ইউনিয়ন",
        village: "গ্রাম",
        neighborhood: "পাড়া / মহল্লা",
      } as Record<string, string>
    )[kind] || kind
  );
}
