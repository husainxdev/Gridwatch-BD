"use client";
import { useEffect, useState } from "react";
import { LuChevronRight } from "react-icons/lu";

type Village = {
  id: string;
  name_bn: string | null;
  name_en: string | null;
  upazila: string | null;
  union: string | null;
  source_url: string | null;
};
type VillagePage = {
  items: Village[];
  total: number;
  page: number;
  pageSize: number;
  catalogTotal: number;
};

export function NearbyVillageDirectory({ en }: { en: boolean }) {
  const [query, setQuery] = useState("");
  const [committed, setCommitted] = useState("");
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<VillagePage | null>(null);
  const [pending, setPending] = useState(true);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const village = params.get("village");
    if (village) {
      setQuery(village);
      setCommitted(village);
    }
  }, []);
  const l = (bn: string, eng: string) => (en ? eng : bn);
  const num = (value: number) => value.toLocaleString(en ? "en-GB" : "bn-BD");
  const getName = (row: Village) =>
    (en ? (row.name_en ?? row.name_bn) : (row.name_bn ?? row.name_en)) ??
    l("নাম নেই", "Name unavailable");
  useEffect(() => {
    const timer = setTimeout(() => {
      setCommitted(query.trim());
      setPage(1);
    }, 70);
    return () => clearTimeout(timer);
  }, [query]);
  useEffect(() => {
    const controller = new AbortController();
    setPending(true);
    setFailed(false);
    const params = new URLSearchParams({
      view: "villages",
      search: committed,
      page: String(page),
    });
    void fetch("/nearby-evidence?" + params, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Village directory unavailable");
        const value = (await response.json()) as VillagePage;
        if (!controller.signal.aborted) setResult(value);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setPending(false);
      });
    return () => controller.abort();
  }, [committed, page, retry]);
  const busy = pending || query.trim() !== committed;
  const pages = Math.max(
    1,
    Math.ceil((result?.total ?? 0) / (result?.pageSize ?? 8)),
  );
  return (
    <section
      className="nearby-village-directory"
      id="nearby-village-directory"
      aria-labelledby="nearby-village-title"
    >
      <header className="nearby-compare-heading">
        <h4 id="nearby-village-title">{l("গ্রামের নাম", "Village names")}</h4>
        {result && (
          <span>
            {num(result.catalogTotal)}{" "}
            {l("গ্রাম · জনশুমারি", "villages · census")}
          </span>
        )}
      </header>
      {query && (
        <button
          className="village-query-clear"
          type="button"
          onClick={() => {
            setQuery("");
            setCommitted("");
            setPage(1);
          }}
        >
          {l("সব গ্রাম", "All villages")}
        </button>
      )}
      {busy ? (
        <p role="status">{l("নাম খোঁজা হচ্ছে…", "Loading village names…")}</p>
      ) : failed ? (
        <p role="status">
          {l("তালিকা পাওয়া যায়নি।", "Directory unavailable.")}{" "}
          <button type="button" onClick={() => setRetry((x) => x + 1)}>
            {l("আবার চেষ্টা করুন", "Retry")}
          </button>
        </p>
      ) : result?.items.length ? (
        <>
          <ul className="nearby-village-names">
            {result.items.map((row) => (
              <li key={row.id}>
                <a
                  className="village-entry-link"
                  href={"/villages/" + encodeURIComponent(row.id)}
                >
                  <span className="village-letter" aria-hidden="true">
                    {Array.from(getName(row))[0]?.toLocaleUpperCase()}
                  </span>
                  <span className="village-entry-text">
                    <strong>{getName(row)}</strong>
                    <small>{row.upazila?.replace(/ Upazila$/, "")}</small>
                  </span>
                  <LuChevronRight
                    size={15}
                    className="village-entry-arrow"
                    aria-hidden="true"
                  />
                </a>
              </li>
            ))}
          </ul>
          {pages > 1 && (
            <nav
              className="nearby-village-pagination"
              aria-label={l("গ্রামের তালিকার পাতা", "Village directory pages")}
            >
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((i) => i - 1)}
              >
                {l("আগের", "Previous")}
              </button>
              <span aria-live="polite">
                {num(page)} / {num(pages)}
              </span>
              <button
                type="button"
                disabled={page >= pages}
                onClick={() => setPage((i) => i + 1)}
              >
                {l("পরের", "Next")}
              </button>
            </nav>
          )}
        </>
      ) : (
        <p role="status">
          {l(
            "নাম মেলেনি। অন্য বানানে খুঁজে দেখুন।",
            "No matches. Try another spelling.",
          )}
        </p>
      )}
    </section>
  );
}
