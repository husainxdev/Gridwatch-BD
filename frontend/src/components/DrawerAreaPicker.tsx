import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { api, ApiError, type Location, type Page } from "../client";
import type { DirectoryPlace } from "../AreaDirectory";
import { uiLabel } from "../bangla";
import { usePlaceLabel, useTranslations } from "../language";
import { LuMapPin, LuSearch, LuX } from "../icons";
import { AreaCascade } from "./AreaCascade";
import { SkeletonLine } from "./Skeleton";
import { Button, TextInput } from "./ui";

type Suggestion = {
  area: Location;
  ancestors: Location[];
  match: "exact" | "prefix" | "fuzzy";
};

type SuggestionState = {
  term: string;
  attempt: number;
  items: Suggestion[];
  error?: number;
};

const selectableKinds = ["upazila", "ward", "city_corporation"];

// Compare characters rather than inserting HTML around matches. Ward aliases can
// match the number even when the displayed label says "১ নম্বর ওয়ার্ড".
function displayMatch(label: string, query: string, exact: boolean): ReactNode {
  const normalize = (text: string) =>
    text
      .normalize("NFKC")
      .toLowerCase()
      .replace(/[০-৯]/g, (digit) => String(digit.charCodeAt(0) - 0x09e6));
  const term = normalize(query.trim()).replace(/\s+/g, " ");
  const characters = Intl.Segmenter
    ? [...new Intl.Segmenter("bn", { granularity: "grapheme" }).segment(label)]
    : Array.from(label.matchAll(/./gu), (entry) => ({
        segment: entry[0],
        index: entry.index,
      }));
  const normalized = characters
    .map(({ segment }) => normalize(segment))
    .join("");
  let match = normalized.indexOf(term);
  let length = term.length;
  if (match < 0) {
    const number = term.match(/(?:^|[^0-9])0*([0-9]+)(?=$|[^0-9])/);
    const ordinal =
      number &&
      new RegExp(`(?:^|[^0-9])(${number[1]})(?=$|[^0-9])`).exec(normalized);
    if (ordinal) {
      match = ordinal.index + ordinal[0].indexOf(ordinal[1]);
      length = ordinal[1].length;
    } else if (exact) {
      return <strong>{label}</strong>;
    } else {
      return label;
    }
  }
  let offset = 0;
  let start = -1;
  let end = label.length;
  for (const { segment, index } of characters) {
    if (start === -1 && offset + normalize(segment).length > match)
      start = index;
    if (offset >= match + length) {
      end = index;
      break;
    }
    offset += normalize(segment).length;
  }
  if (start === -1) return label;
  return (
    <>
      {label.slice(0, start)}
      <strong>{label.slice(start, end)}</strong>
      {label.slice(end)}
    </>
  );
}

export function DrawerAreaPicker({
  area,
  searchId,
  selectedAreaId,
  initialQuery,
  recent,
  onChange,
  savedContent,
}: {
  area: Location | null;
  searchId: string;
  selectedAreaId?: string;
  initialQuery?: string;
  recent: Location[];
  onChange: (area: Location | null) => void;
  savedContent: ReactNode;
}) {
  const t = useTranslations();
  const placeLabel = usePlaceLabel();
  const listId = useId();
  const input = useRef<HTMLInputElement>(null);
  const resolved = useRef<string | null>(null);
  const [chain, setChain] = useState<Location[]>([]);
  const [query, setQuery] = useState(initialQuery ?? "");
  const [open, setOpen] = useState(true);
  const [active, setActive] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [chainAttempt, setChainAttempt] = useState(0);
  const [chainError, setChainError] = useState(false);
  const [response, setResponse] = useState<SuggestionState | null>(null);
  const [historical, setHistorical] = useState<{ term: string; items: DirectoryPlace[] } | null>(null);
  const term = query.normalize("NFKC").trim();
  const loaded =
    response?.term === term && response.attempt === attempt ? response : null;
  const groups = new Map<string, Suggestion[]>();
  for (const result of loaded?.items ?? []) {
    const kind = result.area.kind;
    if (!groups.has(kind)) groups.set(kind, []);
    groups.get(kind)!.push(result);
  }
  const items = [...groups.values()].flat();
  const expanded = open && !!term && items.length > 0;
  const activeIndex = items.findIndex(({ area }) => area.id === active);
  const currentId = area?.id;

  useEffect(() => {
    if (!currentId || resolved.current === currentId || !area) return;
    const controller = new AbortController();
    setChainError(false);
    setChain([area]);
    api<{ items: Location[] }>(`/api/locations/${currentId}/ancestors`, {
      signal: controller.signal,
    })
      .then((result) => {
        if (!controller.signal.aborted) {
          resolved.current = currentId;
          setChain([...result.items, area]);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setChainError(true);
      });
    return () => controller.abort();
  }, [area, currentId, chainAttempt]);

  useEffect(() => {
    if (!term || !open) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({ q: term, limit: "8" });
        if (selectedAreaId) params.set("selected_area", selectedAreaId);
        const result = await api<{ items: Suggestion[] }>(
          `/api/areas/suggest?${params}`,
          { signal: controller.signal },
          false,
        );
        if (!controller.signal.aborted)
          setResponse({ term, attempt, items: result.items });
      } catch (cause) {
        if (!controller.signal.aborted) {
          setResponse({
            term,
            attempt,
            items: [],
            error: cause instanceof ApiError ? cause.status : 0,
          });
        }
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [term, open, attempt, selectedAreaId]);

  // Historical census places are informational only, never report targets.
  useEffect(() => {
    if (!term || !open) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      void api<Page<DirectoryPlace>>(
        `/api/directory?branch=census2022&search=${encodeURIComponent(term)}&page_size=3`,
        { signal: controller.signal },
        false,
      ).then((result) => {
        if (!controller.signal.aborted) setHistorical({ term, items: result.items });
      }).catch(() => {
        if (!controller.signal.aborted) setHistorical({ term, items: [] });
      });
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [term, open, attempt]);

  function choose({ area, ancestors }: Suggestion) {
    resolved.current = area.id;
    setChain([...ancestors, area]);
    onChange(area);
    setChainError(false);
    setQuery("");
    setResponse(null);
    setOpen(false);
    setActive(null);
    input.current?.focus();
  }

  function chooseRecent(next: Location) {
    onChange(next);
    setOpen(false);
  }

  function handleKeys(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape" && open && term) {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      setActive(null);
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (!term) return;
      event.preventDefault();
      setOpen(true);
      if (!items.length) return;
      const direction = event.key === "ArrowDown" ? 1 : -1;
      const next =
        activeIndex < 0
          ? direction > 0
            ? 0
            : items.length - 1
          : (activeIndex + direction + items.length) % items.length;
      setActive(items[next].area.id);
      document
        .getElementById(`${listId}-${items[next].area.id}`)
        ?.scrollIntoView({ block: "nearest" });
      return;
    }
    if (
      event.key === "Enter" &&
      expanded &&
      activeIndex >= 0 &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault();
      choose(items[activeIndex]);
    }
  }

  return (
    <>
      <div
        className="area-autocomplete"
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) {
            setOpen(false);
            setActive(null);
          }
        }}
      >
        <label htmlFor={searchId}>{t("এলাকার নাম খুঁজুন")}</label>
        <div className="location-search-input">
          <LuSearch aria-hidden="true" />
          <TextInput
            ref={input}
            id={searchId}
            value={query}
            placeholder={t("যেমন: সিলেট, ওয়ার্ড ১")}
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={expanded}
            aria-controls={expanded ? listId : undefined}
            aria-activedescendant={
              expanded && activeIndex >= 0
                ? `${listId}-${items[activeIndex].area.id}`
                : undefined
            }
            autoComplete="off"
            maxLength={100}
            onFocus={() => setOpen(true)}
            onChange={(event) => {
              setQuery(event.target.value);
              setOpen(true);
              setActive(null);
            }}
            onKeyDown={handleKeys}
          />
          {!!query && (
            <Button
              className="btn-ghost"
              type="button"
              aria-label={t("অনুসন্ধান মুছুন")}
              onClick={() => {
                setQuery("");
                setResponse(null);
                setActive(null);
                setOpen(true);
                input.current?.focus();
              }}
            >
              <LuX aria-hidden="true" />
            </Button>
          )}
        </div>
        {open && term && (
          <div className="area-suggestion-panel">
            {!loaded ? (
              <div className="area-suggestion-loading" role="status">
                <span className="sr-only">{t("এলাকা খোঁজা হচ্ছে…")}</span>
                <SkeletonLine />
                <SkeletonLine width="medium" />
              </div>
            ) : loaded.error !== undefined ? (
              <div className="area-picker-inline" role="status">
                <span>
                  {t(
                    loaded.error === 401
                      ? "প্রিভিউতে আবার প্রবেশ করে খুঁজুন।"
                      : "এলাকার সাজেশন লোড হয়নি।",
                  )}
                </span>
                <Button
                  className="btn-outline"
                  type="button"
                  onClick={() => {
                    setAttempt((previous) => previous + 1);
                    input.current?.focus();
                  }}
                >
                  {t("আবার চেষ্টা করুন")}
                </Button>
              </div>
            ) : !items.length ? (
              <div className="area-picker-inline">
                <p role="status">
                  {t(
                    "কোনো এলাকা পাওয়া যায়নি। নাম বা নম্বর বদলে দেখুন, অথবা নিচের তালিকা থেকে বাছুন।",
                  )}
                </p>
                <a
                  className="btn btn-outline"
                  href={`#${searchId}-cascade`}
                  onClick={(event) => {
                    event.preventDefault();
                    document
                      .getElementById(`${searchId}-cascade`)
                      ?.querySelector<HTMLSelectElement>(
                        "select:not(:disabled)",
                      )
                      ?.focus();
                  }}
                >
                  {t("তালিকা থেকে বাছুন")}
                </a>
              </div>
            ) : (
              <ul
                id={listId}
                role="listbox"
                aria-label={t("এলাকার সাজেশন")}
                className="area-suggestion-list"
              >
                {[...groups].map(([kind, results]) => (
                  <li key={kind} role="group" aria-label={uiLabel(kind, t)}>
                    <p className="area-suggestion-group" aria-hidden="true">
                      {uiLabel(kind, t)}
                    </p>
                    {results.map((result) => {
                      const { area, ancestors, match } = result;
                      const label = placeLabel(area.name_bn, area.name_en);
                      const context = ancestors
                        .slice(-2)
                        .reverse()
                        .map((parent) =>
                          placeLabel(parent.name_bn, parent.name_en),
                        )
                        .join(", ");
                      return (
                        <div
                          id={`${listId}-${area.id}`}
                          key={area.id}
                          role="option"
                          aria-selected={active === area.id}
                          className="area-suggestion-row"
                          onPointerDown={(event) => event.preventDefault()}
                          onClick={() => choose(result)}
                        >
                          <LuMapPin aria-hidden="true" />
                          <span>
                            <span>
                              {displayMatch(label, term, match === "exact")}
                            </span>
                            {!!context && <small>{context}</small>}
                          </span>
                        </div>
                      );
                    })}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        {open && !term && recent.length > 0 && (
          <section
            className="area-drawer-recents"
            aria-label={t("সাম্প্রতিক এলাকা")}
          >
            <h3>{t("সাম্প্রতিক এলাকা")}</h3>
            <div className="area-saved-chips">
              {recent.map((item) => (
                <Button
                  className="btn-outline"
                  type="button"
                  key={item.id}
                  onClick={() => chooseRecent(item)}
                >
                  {placeLabel(item.name_bn, item.name_en)}
                </Button>
              ))}
            </div>
          </section>
        )}
      </div>
      {term && historical?.term === term && historical.items.length > 0 && (
        <section className="finder-historical" aria-label={t("গ্রাম ও মহল্লার পরিচয়")}>
          <h3>{t("গ্রাম ও মহল্লার তালিকায় পাওয়া গেছে")}</h3>
          <p>{t("২০২২ সালের পরিচয়। বর্তমান বিদ্যুৎ রিপোর্ট দেওয়ার এলাকা হিসেবে যাচাই করা হয়নি।")}</p>
          <ul>
            {historical.items.map((place) => (
              <li key={place.id}>
                <a href={`/areas?branch=census2022&search=${encodeURIComponent(place.name_en || place.name_bn || term)}`}>
                  <LuMapPin aria-hidden="true" />
                  <span>
                    <strong>{placeLabel(place.name_bn, place.name_en)}</strong>
                    <small>{place.ancestors.map((node) => node.name).join(" › ")}</small>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
      <a className="directory-discovery" href={term ? `/areas?search=${encodeURIComponent(term)}` : "/areas"}>
        {t(term ? "সব তালিকায় খুঁজুন" : "উপজেলা, ইউনিয়ন, গ্রাম ও মহল্লার বড় তালিকা খুঁজুন")}
      </a>
      {!term && savedContent}
      {chainError && (
        <div className="area-picker-inline" role="status">
          <span>{t("এলাকার পূর্বসূরি লোড হয়নি।")}</span>
          <Button
            className="btn-outline"
            type="button"
            onClick={() => setChainAttempt((previous) => previous + 1)}
          >
            {t("আবার চেষ্টা করুন")}
          </Button>
        </div>
      )}
      <div id={`${searchId}-cascade`}>
        <AreaCascade
          chain={chain}
          onChoose={(node, nextChain) => {
            const picked =
              node?.verification_status === "verified" &&
              selectableKinds.includes(node.kind)
                ? node
                : null;
            resolved.current = picked?.id ?? null;
            setChain(nextChain);
            onChange(picked);
            setOpen(false);
            setChainError(false);
          }}
        />
      </div>
      {!!term && savedContent}
    </>
  );
}
