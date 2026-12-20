"use client";
import { LuSearch, LuChevronDown, LuFileClock } from "react-icons/lu";
import { usePolling } from "./polling";
import { shortTime } from "./client";
import { useState, useEffect } from "react";
import archive from "./sylhet-office-notices.json";
import { useLabels } from "./verdict/Controls";

type Feeder = {
  office_bn: string;
  office_en: string;
  feeder: string;
  coverage: string;
  name_bn: string;
  name_en: string | null;
  location_id: string;
  source_url: string;
  verified_at: string;
};

function FeederCoverage({ query }: { query: string }) {
  const { l, en } = useLabels();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(query);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [query]);
  const result = usePolling<Feeder[]>(
    "/api/feeders?search=" + encodeURIComponent(search) + "&page=" + page,
    "public",
  );
  const rows = Array.isArray(result.data) ? result.data : [];
  return (
    <section aria-labelledby="feeder-coverage">
      <h3 id="feeder-coverage">
        {l("যাচাইকৃত ফিডার ও সংযোগ এলাকা", "Verified feeders and coverage")}
      </h3>
      {query !== search || result.loading ? (
        <p>{l("খোঁজা হচ্ছে…", "Searching…")}</p>
      ) : result.error || !Array.isArray(result.data) ? (
        <p>{l("ফিডারের তথ্য আনা যায়নি।", "Feeder data unavailable.")}</p>
      ) : !rows.length ? (
        <p>
          {l(
            "যাচাইকৃত ফিডার ম্যাপিং পাওয়া যায়নি।",
            "No verified feeder mapping found.",
          )}
        </p>
      ) : (
        <div className="office-notice-grid">
          {rows.slice(0, 10).map((row) => (
            <details key={row.location_id + row.office_en + row.feeder}>
              <summary>
                {row.feeder} · {l(row.office_bn, row.office_en)} ·{" "}
                {(en && row.name_en) || row.name_bn}
              </summary>
              <p>{row.coverage}</p>
              <p>
                {l("শেষ যাচাই", "Last verified")} · {shortTime(row.verified_at)}
              </p>
              <a
                href={row.source_url}
                target="_blank"
                rel="noopener noreferrer"
              >
                {l("মূল প্রমাণ", "Original source")}
              </a>
              {" · "}
              <a href={"/notices?location_id=" + row.location_id}>
                {l("এলাকার নোটিশ", "Area notices")}
              </a>
            </details>
          ))}
        </div>
      )}
      {page > 1 && (
        <button type="button" onClick={() => setPage(page - 1)}>
          {l("আগের পাতা", "Previous")}
        </button>
      )}
      {rows.length > 10 && page < 10000 && (
        <button type="button" onClick={() => setPage(page + 1)}>
          {l("পরের পাতা", "Next")}
        </button>
      )}
    </section>
  );
}

export function SylhetOfficeArchive() {
  const { l, num, en } = useLabels();
  const names: Record<string, string> = {
    pdb: "জেলা বিদ্যুৎ উন্নয়ন বোর্ড অফিস",
    pdb1: "বিউবো, সিলেট বিতরণ বিভাগ ১",
    pdb2: "বিউবো, সিলেট বিতরণ বিভাগ ২",
    pdb3: "বিউবো, সিলেট বিতরণ বিভাগ ৩",
    pdb4: "বিউবো, সিলেট বিতরণ বিভাগ ৪",
    pdb5: "বিউবো, সিলেট বিতরণ বিভাগ ৫",
    pbs1: "সিলেট পল্লী বিদ্যুৎ সমিতি ১",
    pbs2: "সিলেট পল্লী বিদ্যুৎ সমিতি ২",
  };
  const [query, setQuery] = useState("");
  const normalize = (value: string) =>
    value
      .normalize("NFC")
      .toLowerCase()
      .replace(/[০-৯]/g, (d) => String("০১২৩৪৫৬৭৮৯".indexOf(d)))
      .replace(/[\s,.-]+/g, "");
  const term = normalize(query);
  const matches = archive.offices.flatMap((office) => {
    const division = office.id.slice(3);
    const alias = office.id.startsWith("pbs")
      ? "পবিস" + division
      : "বিভাগ" + division;
    const officeMatch = [office.id, office.name, names[office.id], alias].some(
      (name) => normalize(name ?? "").includes(term),
    );
    const items = officeMatch
      ? office.items
      : office.items.filter((item) => normalize(item.title).includes(term));
    return officeMatch || items.length ? [{ ...office, items }] : [];
  });
  const total = archive.offices.reduce(
    (count, office) => count + office.items.length,
    0,
  );
  const date = new Intl.DateTimeFormat(en ? "en-GB" : "bn-BD", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Dhaka",
  }).format(new Date(archive.checkedAt));
  return (
    <section
      className="panel office-notice-archive"
      id="sylhet-offices"
      aria-labelledby="sylhet-office-title"
    >
      <h2 id="sylhet-office-title">
        {l("সিলেটের বিদ্যুৎ অফিসের নোটিশ", "Sylhet utility notice boards")}
      </h2>
      <p>
        {num(archive.offices.length)} {l("অফিস", "offices")} · {num(total)}{" "}
        {l("সংগৃহীত প্রকাশিত এন্ট্রি", "collected published entries")} ·{" "}
        {l("শেষ যাচাই", "Last checked")} {date} ({l("ঢাকা", "Dhaka")})
      </p>
      <p>
        {l(
          "আর্কাইভের নোটিশ বর্তমান বিদ্যুৎ-অবস্থা জানায় না।",
          "Archive notices do not show current power status.",
        )}
      </p>
      <div className="office-tools">
        <label>
          <LuSearch aria-hidden />{" "}
          <input
            type="search"
            className="input input-bordered"

            aria-label={l("দপ্তর বা ফিডার খুঁজুন", "Search offices or feeders")}
            placeholder={l(
              "দপ্তর, ফিডার বা নোটিশ খুঁজুন",
              "Office, feeder or notice title",
            )}
            maxLength={100}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <a className="btn btn-outline" href="/offline.html?saved">
          <LuFileClock aria-hidden />
          {l("সংরক্ষিত সূচি · কম ডেটা", "Saved schedules · Low data")}
        </a>
      </div>{" "}
      <FeederCoverage query={query.trim()} />
      <h3>{l("দপ্তরের আর্কাইভ", "Office archives")}</h3>
      <p role="status">
        {matches.length
          ? l(
              "মিলেছে " + num(matches.length) + "টি দপ্তর",
              "Matching offices: " + matches.length,
            )
          : l("আর্কাইভে মিল পাওয়া যায়নি।", "No matching archive entry.")}
      </p>
      <div className="office-notice-grid">
        {matches.map((office) => (
          <details key={office.id + term} open={!!term}>
            <summary>
              <LuChevronDown aria-hidden />
              <strong>{l(names[office.id] ?? office.name, office.name)}</strong>
              <span>
                {!office.available || !office.complete
                  ? l("অসম্পূর্ণ", "Incomplete")
                  : office.items.length
                    ? num(office.items.length) + l("টি এন্ট্রি", " entries")
                    : l("নোটিশ মেলেনি", "No entries")}
              </span>
            </summary>
            {!office.available || !office.complete ? (
              <p>
                {l(
                  "সম্পূর্ণ তালিকা যাচাই করা যায়নি।",
                  "The complete list could not be checked.",
                )}
              </p>
            ) : !office.items.length ? (
              <p>
                {l(
                  "প্রকাশ্য বোর্ডে নোটিশ পাওয়া যায়নি।",
                  "No entries were found on the public board.",
                )}
              </p>
            ) : null}
            {!!office.items.length && (
              <ul>
                {office.items.map((item) => (
                  <li key={item.url}>
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {item.title}
                    </a>
                    {item.date && <span>{item.date}</span>}
                  </li>
                ))}
              </ul>
            )}
            <a href={office.archive} target="_blank" rel="noopener noreferrer">
              {l("অফিসের মূল নোটিশ বোর্ড", "Official office notice board")}
            </a>
          </details>
        ))}
      </div>
    </section>
  );
}
