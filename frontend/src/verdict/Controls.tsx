import { searchNeighborhoods, type Neighborhood } from "./neighborhoods";
import { pinKey } from "./pins";
import { useEffect, useRef, useState } from "react";
import { LuSearch, LuShare2, LuX } from "react-icons/lu";
import toast from "react-hot-toast";
import { api, type Location } from "../client";
import { usePlaceLabel, useLanguage } from "../language";
import { useSelectedArea } from "../selected-area";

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
export function Search({
  select,
  selectNeighborhood,
}: {
  select: (id: string) => void;
  selectNeighborhood: (place: Neighborhood) => void;
}) {
  const { l, name } = useLabels();
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState(""),
    [active, setActive] = useState(0),
    [open, setOpen] = useState(false);
  const [items, setItems] = useState<Location[] | null>(null);
  const [failed, setFailed] = useState(false);
  const term = query.trim();
  const matches = [
    ...searchNeighborhoods(term).map((place) => ({
      key: place.en,
      label: l(place.bn, place.en),
      pick: () => selectNeighborhood(place),
    })),
    ...(items ?? []).map((area) => ({
      key: area.id,
      label: name(area),
      pick: () => select(area.id),
    })),
  ];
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
        api<{ items: { area: Location }[] }>(
          "/api/areas/suggest?q=" + encodeURIComponent(term) + "&limit=8",
          { signal: c.signal },
          false,
        )
          .then((r) => {
            if (!c.signal.aborted) setItems(r.items.map((s) => s.area));
          })
          .catch(() => {
            if (!c.signal.aborted) setFailed(true);
          }),
      250,
    );
    return () => {
      clearTimeout(timer);
      c.abort();
    };
  }, [term, open]);
  function pick(index: number) {
    matches[index]?.pick();
    setQuery("");
    setOpen(false);
    setItems(null);
  }
  const shown = open && !!term;
  return (
    <div className="search-wrap">
      <div className="search-input-box">
        <span className="search-icon">
          <LuSearch size={16} />
        </span>
        <input
          ref={input}
          className="search-input"
          id="area-search"
          autoComplete="off"
          placeholder={l(
            "পাড়ার নাম লিখুন, যেমন জিন্দাবাজার",
            "Search a neighborhood, e.g. Zindabazar",
          )}
          aria-label={l("এলাকা খুঁজুন", "Search areas")}
          role="combobox"
          aria-expanded={shown}
          aria-controls="matches"
          aria-activedescendant={
            shown && matches[active] ? "match" + active : undefined
          }
          value={query}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onChange={(e) => {
            setQuery(e.target.value);
            setItems(null);
            setFailed(false);
            setOpen(true);
            setActive(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setOpen(false);
              return;
            }
            if (!matches.length || !shown) return;
            if (e.key === "Enter") {
              e.preventDefault();
              pick(active);
            }
            if (["ArrowDown", "ArrowUp"].includes(e.key)) {
              e.preventDefault();
              const i =
                (active + matches.length + (e.key === "ArrowUp" ? -1 : 1)) %
                matches.length;
              setActive(i);
              document
                .getElementById("match" + i)
                ?.scrollIntoView({ block: "nearest" });
            }
          }}
        />
        <span className="search-kbd">/</span>
      </div>
      <div
        role="listbox"
        id="matches"
        className={"search-dropdown" + (shown ? " open" : "")}
      >
        {matches.length ? (
          matches.map((match, i) => (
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
              {match.label}
            </button>
          ))
        ) : (
          <div className="search-item">
            {failed
              ? l("খোঁজা যায়নি। আবার চেষ্টা করুন", "Search failed. Try again")
              : items
                ? l(
                    "এলাকা পাওয়া যায়নি। বানান বদলে দেখুন",
                    "No results. Try another spelling",
                  )
                : l("খুঁজছি…", "Searching…")}
          </div>
        )}
      </div>
    </div>
  );
}

export function Actions({
  pins,
  update,
}: {
  pins: string[];
  update: (ids: string[]) => void;
}) {
  const { l, name } = useLabels(),
    { area, open } = useSelectedArea();
  const modal = useRef<HTMLDialogElement>(null);
  const [prefs, setPrefs] = useState([false, false]);
  const key = "gw_alerts_" + area?.id;
  const pinned = area && pins.includes(area.id);
  async function share() {
    const url = new URL("/", location.origin);
    if (area) url.searchParams.set("location_id", area.id);
    try {
      if (navigator.share)
        await navigator.share({ title: "GridWatch BD", url: url.href });
      else {
        await navigator.clipboard.writeText(url.href);
        toast.success(l("লিংক কপি হয়েছে", "Link copied"));
      }
    } catch (e) {
      if (!(e instanceof Error && e.name === "AbortError"))
        toast.error(l("শেয়ার করা যায়নি", "Could not share"));
    }
  }
  return (
    <>
      <button
        id="btn-pin"
        className={pinned ? "btn-util active" : "btn-util"}
        aria-pressed={!!pinned}
        onClick={(e) => {
          if (!area) return open(e.currentTarget);
          const ids = pinned
            ? pins.filter((id) => id !== area.id)
            : [area.id, ...pins];
          update(ids);
          store(pinKey, JSON.stringify(ids));
        }}
      >
        📌 {pinned ? l("পিন করা", "Pinned") : l("পিন করুন", "Pin")}
      </button>
      <button
        className="btn-util"
        id="btn-alert"
        onClick={(e) => {
          if (!area) return open(e.currentTarget);
          setPrefs([0, 1].map((i) => read(key + i) === "true"));
          modal.current?.showModal();
        }}
      >
        🔔 {l("অ্যালার্ট", "Alerts")}
      </button>
      <button className="btn-share" onClick={share}>
        <LuShare2 size={14} />
        {l("শেয়ার", "Share")}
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
              🔔 {area && name(area)} — {l("অ্যালার্ট", "Alerts")}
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
            l("এলে জানান", "When power returns"),
            l("গেলে জানান", "When power goes out"),
          ].map((label, i) => (
            <div className="alert-row" key={label}>
              <div>
                <div className="alert-row-title">{label}</div>
                <div className="alert-row-sub">
                  {i === 0
                    ? l("এলাকায় বিদ্যুৎ ফেরার খবর", "Power restoration updates")
                    : l(
                        "লোডশেডিং বা বিভ্রাট শুরুর খবর",
                        "Power interruption updates",
                      )}
                </div>
              </div>
              <label className="switch">
                <input
                  type="checkbox"
                  role="switch"
                  aria-label={label}
                  checked={prefs[i]}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setPrefs(prefs.map((x, j) => (j === i ? checked : x)));
                    store(key + i, String(checked));
                  }}
                />
                <span className="switch-slider" />
              </label>
            </div>
          ))}
          <p className="alert-demo-note">
            {l(
              "ডেমো · পছন্দ শুধু এই ব্রাউজারে সেভ হয়। সার্ভার থেকে বার্তা পাঠানো হয় না।",
              "Demo · Saved in this browser only. No server alerts are sent.",
            )}
          </p>
        </div>
      </dialog>
    </>
  );
}
