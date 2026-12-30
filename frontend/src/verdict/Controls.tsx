import { nearbyEvidence } from "../json-request";
import { parseWards, type Ward } from "./ward-evidence";
import { parseVillagePage, type Village } from "./village-page";
import {
  recentLabels,
  searchState,
  hierarchy,
  aliasKey as areaSearchKey,
} from "./search-state";
import {
  neighborhoods,
  searchNeighborhoods,
  type Neighborhood,
} from "./neighborhoods";
import { searchUtilityContacts } from "../sylhet-official-contacts";
import { useEffect, useRef, useState } from "react";
import { LuSearch, LuShare2, LuX, LuPin, LuBell } from "react-icons/lu";
import toast from "react-hot-toast";
import { api, type Location } from "../client";
import { usePlaceLabel, useLanguage } from "../language";
import { useSelectedArea } from "../selected-area";
import { useSession } from "../session";

export function useLabels() {
  const { locale } = useLanguage(),
    place = usePlaceLabel();
  const en = locale === "en";
  return {
    en,
    l: (bn: string, eng: string) => (en ? eng : bn),
    name: (a: Location) => place(a.name_bn, a.name_en),
    num: (v: number) => v.toLocaleString(en ? "en" : "bn"),
  };
}
export function store(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    toast.error("সেভ করা যায়নি");
  }
}
export function read(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function spellingDistance(left: string, right: string) {
  const a = Array.from(left),
    b = Array.from(right);
  const dp = Array.from({ length: a.length + 1 }, (_, i) =>
    Array.from({ length: b.length + 1 }, (_, j) =>
      i === 0 ? j : j === 0 ? i : 0,
    ),
  );
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + Number(a[i - 1] !== b[j - 1]),
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        dp[i][j] = Math.min(dp[i][j], dp[i - 2][j - 2] + 1);
    }
  return dp[a.length][b.length];
}

export function Search({ select }: { select: (id: string) => void }) {
  const { l, name, en } = useLabels();
  const input = useRef<HTMLInputElement>(null);
  const { user, checking } = useSession();
  const historyKey = "gw:recent-areas:" + (user?.id ?? "guest");
  const [recent, setRecent] = useState<string[]>([]);
  useEffect(() => {
    setRecent([]);
    if (checking) return;
    try {
      setRecent(recentLabels(sessionStorage.getItem(historyKey)));
    } catch {
      /* Search works without storage. */
    }
  }, [historyKey, checking]);
  function saveRecent(labels: string[]) {
    if (checking) return;
    setRecent(labels);
    try {
      if (labels.length)
        sessionStorage.setItem(historyKey, JSON.stringify(labels));
      else sessionStorage.removeItem(historyKey);
    } catch {
      /* Session memory only. */
    }
  }
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const [query, setQuery] = useState(""),
    [activeKey, setActiveKey] = useState<string | null>(null),
    [open, setOpen] = useState(false);
  const [items, setItems] = useState<Location[] | null>(null);
  const [failed, setFailed] = useState(false);

  const [villages, setVillages] = useState<Village[]>([]);
  const [wards, setWards] = useState<Ward[]>([]);
  const [villageReady, setVillageReady] = useState(false);
  const [villageTotal, setVillageTotal] = useState(0);
  const [retry, setRetry] = useState(0);
  const [villageFailed, setVillageFailed] = useState(false);
  const term = query.trim();
  const prefix = areaSearchKey(term) || term;
  const includes = (v: string | null | undefined) =>
    areaSearchKey(v).includes(prefix);
  const starts = (v: string | null | undefined) =>
    areaSearchKey(v).startsWith(prefix);
  const showPower = () => {
    document
      .querySelector("#gw .hero-card")
      ?.scrollIntoView({ block: "start", behavior: "auto" });
  };
  const jumpVillage = (v?: Village) => {
    if (v) {
      window.location.assign("/villages/" + encodeURIComponent(v.id));
      return;
    }
    const url = new URL("/services?section=find", window.location.origin);
    url.searchParams.set("village", term);
    url.hash = "nearby-village-directory";
    window.location.assign(url.toString());
  };
  type Choice = {
    key: string;
    label: string;
    detail: string;
    kind: string;
    pick: () => void;
  };
  const inputKey = areaSearchKey(term);
  const townKey = (place: Neighborhood) =>
    [place.bn, place.en, ...place.aliases].map(areaSearchKey);
  const exactTown = neighborhoods.find((place) =>
    townKey(place).includes(inputKey),
  );
  const shortlist = searchNeighborhoods(term).filter(
    (place) =>
      Array.from(term).length !== 1 ||
      [place.bn, place.en, ...place.aliases].some(starts),
  );
  const scored =
    !exactTown && inputKey.length >= 4 && inputKey.length <= 60
      ? neighborhoods
          .map((place) => ({
            place,
            distance: Math.min(
              ...townKey(place).map((key) => spellingDistance(inputKey, key)),
            ),
          }))
          .filter((item) => item.distance <= (inputKey.length >= 7 ? 2 : 1))
          .sort((a, b) => a.distance - b.distance)
      : [];
  const closest =
    scored[0] && (!scored[1] || scored[1].distance > scored[0].distance)
      ? scored[0].place
      : undefined;
  const townOrder = [
    ...new Set([
      ...(exactTown ? [exactTown] : []),
      ...(closest ? [closest] : []),
      ...shortlist,
      ...neighborhoods.filter(
        (place) =>
          inputKey.length >= 2 &&
          townKey(place).some((key) => key.startsWith(inputKey)),
      ),
      ...scored.map((item) => item.place),
    ]),
  ];
  const towns: Choice[] = townOrder.map((place) => ({
    key: place.en,
    label: l(place.bn, place.en),
    detail: l("সিলেট শহর", "Sylhet city"),
    kind: l("পাড়া", "Neighborhood"),
    pick: () => {
      const url = new URL(window.location.href);
      url.searchParams.delete("location_id");
      url.searchParams.delete("village");
      url.searchParams.delete("village_id");
      url.searchParams.set("neighborhood", place.en);
      url.hash = "area-status-view";
      window.location.assign(url.toString());
    },
  }));
  const verified: Choice[] = term
    ? [
        ...wards
          .filter((ward) =>
            Array.from(term).length === 1
              ? [ward.name_bn, ward.name_en].some(starts)
              : [ward.name_bn, ward.name_en].some(includes),
          )
          .map((ward) => ({
            key: ward.id,
            label: en ? (ward.name_en ?? ward.name_bn) : ward.name_bn,
            detail: l("সিলেট সিটি", "Sylhet city"),
            kind: l("যাচাই করা ওয়ার্ড", "Verified ward"),
            pick: () => {
              select(ward.id);
              showPower();
            },
          })),
        ...(items ?? [])
          .filter(
            (area) =>
              Array.from(term).length !== 1 ||
              [area.name_bn, area.name_en, ...area.aliases].some(starts),
          )
          .map((area) => ({
            key: area.id,
            label: name(area),
            detail: area.ancestor_names?.join(" › ") ?? "",
            kind:
              area.kind === "ward"
                ? l("যাচাই করা ওয়ার্ড", "Verified ward")
                : l("যাচাই করা এলাকা", "Verified area"),
            pick: () => {
              select(area.id);
              showPower();
            },
          })),
      ]
    : [];
  const villageChoices: Choice[] = villages.map((v) => ({
    key: v.id,
    label: (en ? (v.name_en ?? v.name_bn) : (v.name_bn ?? v.name_en))!,
    detail:
      v.upazila?.replace(/ Upazila$/, "") ?? l("সিলেট জেলা", "Sylhet district"),
    kind: l("জনশুমারির গ্রাম", "Census fallback"),
    pick: () => jumpVillage(v),
  }));
  const utilityChoices: Choice[] =
    Array.from(term).length >= 2
      ? searchUtilityContacts(term)
          .slice(0, 3)
          .map((contact) => ({
            key: "utility:" + contact.id,
            label: l(contact.label[0], contact.label[1]),
            detail:
              l(contact.provider[0], contact.provider[1]) +
              " · " +
              (en
                ? contact.phones.join(" / ")
                : contact.phones
                    .join(" / ")
                    .replace(/\d/g, (n) => "০১২৩৪৫৬৭৮৯"[Number(n)])),
            kind: l("বিদ্যুৎ অফিস", "Utility office"),
            pick: () => {
              const url = new URL("/notices", window.location.origin);
              url.searchParams.set("contact", term);
              url.hash = "sylhet-contacts";
              window.location.assign(url.toString());
            },
          }))
      : [];
  const matches: Choice[] = term
    ? [
        ...towns,
        ...new Map(verified.map((item) => [item.key, item])).values(),
        ...utilityChoices,
        ...villageChoices,
        ...(villageTotal > villageChoices.length
          ? [
              {
                key: "all-village-matches",
                label: l("গ্রামের সব মিল দেখুন", "See all matching villages"),
                kind: l("জনশুমারির গ্রাম", "Census fallback"),
                detail: "",
                pick: () => jumpVillage(),
              },
            ]
          : []),
      ]
    : [];
  // A later response can insert wards before an already highlighted village.
  const active = matches.findIndex((match) => match.key === activeKey);
  useEffect(() => {
    if (!open || wards.length) return;
    const c = new AbortController();
    void nearbyEvidence(c.signal)
      .then((data) => {
        if (!c.signal.aborted) setWards(parseWards(data));
      })
      .catch(() => {});
    return () => c.abort();
  }, [open, wards.length, retry]);
  useEffect(() => {
    if (!term || !open) return;
    const c = new AbortController();
    setVillageFailed(false);
    setVillages([]);
    setVillageTotal(0);
    setFailed(false);
    setVillageReady(false);
    setItems(null);
    const timer = setTimeout(() => {
      void nearbyEvidence(
        c.signal,
        new URLSearchParams({ view: "villages", search: term }),
      )
        .then((data) => {
          const page = parseVillagePage(data, 1);
          if (!c.signal.aborted) {
            setVillages(page.items);
            setVillageTotal(page.total);
            setVillageReady(true);
          }
        })
        .catch(() => {
          if (!c.signal.aborted) {
            setVillageFailed(true);
            setVillageReady(true);
          }
        });
    }, 75);
    return () => {
      clearTimeout(timer);
      c.abort();
    };
  }, [query, open, retry, en]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (
        e.key === "/" &&
        !document.querySelector("dialog[open]") &&
        !(e.target instanceof HTMLInputElement)
      ) {
        e.preventDefault();
        input.current?.focus();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  useEffect(() => {
    if (!term || !open) return;
    const c = new AbortController();
    const timer = setTimeout(
      () =>
        api<{ items: { area: Location; ancestors?: Location[] }[] }>(
          "/api/areas/suggest?q=" + encodeURIComponent(term) + "&limit=8",
          { signal: c.signal },
          false,
        )
          .then((r) => {
            if (!c.signal.aborted)
              setItems(
                r.items.map((s) => ({
                  ...s.area,
                  ancestor_names: s.ancestors
                    ? [hierarchy(s.ancestors, en)]
                    : s.area.ancestor_names,
                })),
              );
          })
          .catch(() => {
            if (!c.signal.aborted) {
              setFailed(true);
              setItems([]);
            }
          }),
      250,
    );
    return () => {
      clearTimeout(timer);
      c.abort();
    };
  }, [query, open, retry, en]);
  function pick(index: number) {
    const choice = matches[index];
    setActiveKey(null);
    if (choice && choice.key !== "all-village-matches")
      saveRecent(recentLabels(JSON.stringify(recent), choice.label));
    choice?.pick();
    setQuery("");
    setOpen(false);
    setItems(null);
  }
  const shown = open && !!term;
  const historyOpen = open && !term && recent.length > 0 && !checking;
  const phase = searchState(
    items !== null,
    villageReady,
    failed || villageFailed,
    matches.length,
  );
  return (
    <div
      className="search-wrap"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) {
          setActiveKey(null);
          setOpen(false);
        }
      }}
      role="search"
      aria-busy={!ready}
    >
      <div className="search-input-box">
        <button
          className="search-icon"
          type="button"
          disabled={!ready}
          aria-label={l("খুঁজুন", "Search")}
          onClick={() => {
            input.current?.focus();
            setOpen(true);
          }}
        >
          <LuSearch size={18} aria-hidden />
        </button>
        <input
          ref={input}
          className="search-input"
          id="area-search"
          disabled={!ready}
          autoComplete="off"
          placeholder={l(
            "এলাকা, ওয়ার্ড বা ফিডার খুঁজুন…",
            "Search neighborhoods, wards or feeders…",
          )}
          aria-label={l("এলাকা খুঁজুন", "Search areas")}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={shown}
          aria-controls="matches"
          aria-activedescendant={
            shown && matches[active] ? "match" + active : undefined
          }
          value={query}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}

          onChange={(e) => {
            setQuery(e.target.value);
            setItems(null);
            setVillages([]);
            setVillageTotal(0);
            setVillageReady(false);
            setFailed(false);
            setOpen(true);
            setActiveKey(null);
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing || e.keyCode === 229) return;
            if (
              !shown &&
              term &&
              (e.key === "ArrowDown" || e.key === "ArrowUp")
            ) {
              e.preventDefault();
              setOpen(true);
              return;
            }
            if (e.key === "Escape") {
              setActiveKey(null);
              setOpen(false);
              return;
            }
            if (!matches.length || !shown) return;
            if (e.key === "Enter") {
              e.preventDefault();
              const directTown = exactTown ?? closest;
              const exactWard = wards.find((ward) =>
                [ward.name_bn, ward.name_en].some(
                  (value) => areaSearchKey(value) === inputKey,
                ),
              );
              const exact = matches.findIndex(
                (item) => item.key === (directTown?.en ?? exactWard?.id),
              );
              const index =
                active >= 0
                  ? active
                  : exact >= 0
                    ? exact
                    : matches.length === 1
                      ? 0
                      : -1;
              if (index >= 0) pick(index);
              else setActiveKey(matches[0].key);
            }
            if (["ArrowDown", "ArrowUp"].includes(e.key)) {
              e.preventDefault();
              const i =
                active < 0
                  ? e.key === "ArrowUp"
                    ? matches.length - 1
                    : 0
                  : (active + matches.length + (e.key === "ArrowUp" ? -1 : 1)) %
                    matches.length;
              setActiveKey(matches[i].key);
              document
                .getElementById("match" + i)
                ?.scrollIntoView({ block: "nearest" });
            }
          }}
        />
        <span className="search-kbd">/</span>
      </div>
      <div
        className={
          "search-dropdown search-place-menu" +
          (shown || historyOpen ? " open" : "")
        }
      >
        {historyOpen && (
          <div className="local-days recent-areas">
            <strong>
              {l("সম্প্রতি বাছাই করা এলাকা", "Recently selected areas")}
            </strong>
            {recent.map((label) => (
              <button
                type="button"
                key={label}
                onClick={() => {
                  input.current?.focus();
                  setQuery(label);
                  setActiveKey(null);
                  setItems(null);
                  setVillageReady(false);
                  setVillages([]);
                  setVillageTotal(0);
                  setOpen(true);
                }}
              >
                {label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                saveRecent([]);
                input.current?.focus();
              }}
            >
              {l("ইতিহাস মুছুন", "Clear history")}
            </button>
          </div>
        )}
        {shown && (
          <div role="status" aria-live="polite">
            {phase === "loading"
              ? l("খুঁজছি…", "Searching…")
              : phase === "error"
                ? l("খোঁজা যায়নি। আবার চেষ্টা করুন", "Search failed. Try again")
                : phase === "no_match"
                  ? l(
                      "এলাকা পাওয়া যায়নি। বানান বদলে দেখুন",
                      "No results. Try another spelling",
                    )
                  : null}
          </div>
        )}
        {shown && phase === "error" && (
          <button
            type="button"
            onClick={() => {
              input.current?.focus();
              setRetry((n) => n + 1);
            }}
          >
            {l("আবার চেষ্টা করুন", "Retry")}
          </button>
        )}
        {shown && phase === "no_match" && (
          <a href={"/areas?search=" + encodeURIComponent(term)}>
            {l("এলাকার তালিকা", "Search directory")}
          </a>
        )}
        <div
          role="listbox"
          id="matches"
          aria-label={l("এলাকার ফলাফল", "Area results")}
        >
          {matches.length
            ? matches.map((match, i) => (
                <button
                  key={match.key}
                  role="option"
                  aria-selected={active === i}
                  id={"match" + i}
                  tabIndex={-1}
                  className={"search-item" + (active === i ? " focused" : "")}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => pick(i)}
                >
                  <span>
                    <strong>{match.label}</strong>
                    {match.detail && <small>{match.detail}</small>}
                  </span>
                  <i>{match.kind}</i>
                </button>
              ))
            : null}
        </div>
      </div>
    </div>
  );
}

export function buildWhatsAppShareUrl({
  message,
  sample,
  neighborhoodEn,
  locationId,
  origin,
}: {
  message: string;
  sample: boolean;
  neighborhoodEn?: string;
  locationId?: string;
  origin: string;
}) {
  const url = new URL("/", origin);
  if (sample) url.searchParams.set("preview", "sample");
  if (neighborhoodEn) url.searchParams.set("neighborhood", neighborhoodEn);
  else if (locationId) url.searchParams.set("location_id", locationId);
  const text = message + " " + url.href;
  return "https://wa.me/?text=" + encodeURIComponent(text);
}

export function Actions({
  prefs,
  setAlertPref,
  alertsAvailable,
  message,
  pins,
  update,
  neighborhood,
  sample,
}: {
  neighborhood?: Neighborhood;
  prefs: boolean[];
  setAlertPref: (index: number, value: boolean) => void;
  alertsAvailable: boolean;
  sample: boolean;
  message: string;
  pins: string[];
  update: (ids: string[]) => void;
}) {
  const { l, name } = useLabels(),
    { area, open } = useSelectedArea();
  const modal = useRef<HTMLDialogElement>(null);
  const locationKey = neighborhood ? "place:" + neighborhood.en : area?.id;
  const pinned = !!locationKey && pins.includes(locationKey);
  const [feedback, setFeedback] = useState("");
  async function share() {
    const url = new URL("/", window.location.origin);
    if (sample) url.searchParams.set("preview", "sample");
    if (neighborhood) url.searchParams.set("neighborhood", neighborhood.en);
    else if (area) url.searchParams.set("location_id", area.id);
    try {
      if (navigator.share)
        await navigator.share({
          title: "GridWatch BD",
          text: message,
          url: url.href,
        });
      else {
        await navigator.clipboard.writeText(message + " " + url.href);
        toast.success(l("লিংক কপি হয়েছে", "Link copied"));
      }
      setFeedback(l("শেয়ারের তথ্য প্রস্তুত", "Share details ready"));
    } catch (error) {
      setFeedback(
        error instanceof Error && error.name === "AbortError"
          ? ""
          : l("শেয়ার করা যায়নি", "Could not share"),
      );
    }
  }
  return (
    <>
      <button
        id="btn-pin"
        className={pinned ? "btn-util active" : "btn-util"}
        aria-pressed={!!pinned}
        onClick={(e) => {
          if (!locationKey) return open(e.currentTarget);
          const ids = pinned
            ? pins.filter((id) => id !== locationKey)
            : [locationKey, ...pins];
          update(ids);
        }}
      >
        <LuPin size={16} aria-hidden />{" "}
        {pinned ? l("পিন করা আছে", "Pinned") : l("পিন করুন", "Pin")}
      </button>
      <button
        className="btn-util"
        id="btn-alert"
        onClick={(e) => {
          if (!locationKey) return open(e.currentTarget);
          modal.current?.showModal();
        }}
      >
        <LuBell size={16} aria-hidden /> {l("অ্যালার্ট", "Alerts")}
      </button>
      {feedback && <span role="status">{feedback}</span>}
      <button className="btn-share" type="button" onClick={() => void share()}>
        <LuShare2 size={16} aria-hidden /> {l("শেয়ার", "Share")}
      </button>
      <dialog
        ref={modal}
        className="alert-backdrop"
        aria-labelledby="pref-title"
        onClick={(e) => {
          if (e.target === modal.current) modal.current.close();
        }}
      >
        <div className="alert-modal">
          <div className="alert-modal-head">
            <h3 id="pref-title" className="alert-modal-title">
              <LuBell size={16} aria-hidden />{" "}
              {neighborhood
                ? l(neighborhood.bn, neighborhood.en)
                : area && name(area)}{" "}
              — {l("অ্যালার্ট", "Alerts")}
            </h3>
            <button
              className="alert-close"
              aria-label={l("বন্ধ করুন", "Close")}
              onClick={() => modal.current?.close()}
            >
              <LuX />
            </button>
          </div>
          {[
            l("বিদ্যুৎ এলে জানান", "When power returns"),
            l("বিদ্যুৎ গেলে জানান", "When power goes out"),
          ].map((label, i) => (
            <div className="alert-row" key={label}>
              <div>
                <div className="alert-row-title">{label}</div>
                <div className="alert-row-sub">
                  {i === 0
                    ? l(
                        "অধিকাংশ রিপোর্ট নেই থেকে আছে হলে",
                        "Reports shift from mostly off to mostly on",
                      )
                    : l(
                        "অধিকাংশ রিপোর্ট আছে থেকে নেই হলে",
                        "Reports shift from mostly on to mostly off",
                      )}
                </div>
              </div>
              <label className="switch">
                <input
                  type="checkbox"
                  role="switch"
                  aria-label={label}
                  disabled={!alertsAvailable}
                  checked={alertsAvailable && prefs[i]}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setAlertPref(i, checked);
                  }}
                />
                <span className="switch-slider" />
              </label>
            </div>
          ))}
          <p className="alert-demo-note">
            {alertsAvailable
              ? l(
                  "পেজ খোলা থাকলে স্থানীয় রিপোর্টের পরিবর্তন দেখাবে। এটি বিদ্যুৎ অফিসের তথ্য বা পুশ নোটিফিকেশন নয়।",
                  "Messages appear while this page is open. Community reports only. No utility confirmation or push notifications.",
                )
              : l(
                  "বার্তা পেতে লাইভ পেজে যাচাই করা এলাকা বাছুন।",
                  "Select a verified area outside sample mode to enable messages.",
                )}
          </p>
        </div>
      </dialog>
    </>
  );
}
