"use client";

import { useState } from "react";
import archive from "./sylhet-office-notices.json";
import { useLabels } from "./verdict/Controls";

const OUTAGE_RE =
  /বিদ্যুৎ|সরবরাহ|বন্ধ|শাটডাউন|লোডশেডিং|মেরামত|রক্ষণাবেক্ষণ|ফিডার|shutdown|outage|load\s*shed|maintenance|feeder|power\s*cut/i;

export function SylhetOfficeArchive() {
  const { l, num, en } = useLabels();
  const [outageOnly, setOutageOnly] = useState(false);
  const [query, setQuery] = useState("");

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

  const term = query.trim().toLowerCase();
  const filteredOffices = archive.offices.map((office) => {
    const items = office.items.filter((item) => {
      if (outageOnly && !OUTAGE_RE.test(item.title)) return false;
      if (!term) return true;
      return (
        item.title.toLowerCase().includes(term) ||
        (item.date ?? "").toLowerCase().includes(term) ||
        (names[office.id] ?? office.name).toLowerCase().includes(term)
      );
    });
    return { ...office, items };
  });

  const total = filteredOffices.reduce(
    (count, office) => count + office.items.length,
    0,
  );
  const date = new Intl.DateTimeFormat(en ? "en-GB" : "bn-BD", {
    dateStyle: "medium",
    timeZone: "Asia/Dhaka",
  }).format(new Date(archive.checkedAt));

  return (
    <section
      className="office-notice-archive"
      id="sylhet-offices"
      aria-labelledby="sylhet-office-title"
    >
      <span className="notice-section-label">
        {l("দাপ্তরিক আর্কাইভ", "Official archive")}
      </span>
      <h2 id="sylhet-office-title">
        {l("সিলেটের বিদ্যুৎ অফিসের নোটিশ", "Sylhet utility notice boards")}
      </h2>
      <p>
        {num(archive.offices.length)} {l("অফিস", "offices")} · {num(total)}{" "}
        {l("সংগৃহীত প্রকাশিত এন্ট্রি", "collected published entries")} · {date}
      </p>
      <p>
        {l(
          "আর্কাইভের নোটিশ বর্তমান বিদ্যুৎ-অবস্থা জানায় না।",
          "Archive notices do not show current power status.",
        )}
      </p>
      <div className="office-archive-controls">
        <input
          type="search"
          className="office-archive-search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={l(
            "নোটিশ, বিভাগ বা ফিডার খুঁজুন…",
            "Filter notices, divisions or feeders…",
          )}
          aria-label={l(
            "সিলেট অফিসের আর্কাইভ ফিল্টার করুন",
            "Filter Sylhet office archive",
          )}
        />
        <button
          type="button"
          className="btn office-archive-filter"
          aria-pressed={outageOnly}
          onClick={() => setOutageOnly((prev) => !prev)}
        >
          {outageOnly
            ? l("শুধু বিদ্যুৎ বন্ধের নোটিশ ✓", "Outage notices only ✓")
            : l("শুধু বিদ্যুৎ বন্ধের নোটিশ", "Outage notices only")}
        </button>
      </div>
      <div className="office-notice-grid">
        {filteredOffices.map((office) => (
          <details
            key={office.id}
            open={Boolean(term) && office.items.length > 0}
          >
            <summary>
              <strong>{l(names[office.id] ?? office.name, office.name)}</strong>
              <span className="office-notice-count">
                {num(office.items.length)}{" "}
                {l("টি", office.items.length === 1 ? "entry" : "entries")}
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
                {outageOnly || term
                  ? l(
                      "এই ফিল্টারে কোনো নোটিশ পাওয়া যায়নি।",
                      "No notices match this filter.",
                    )
                  : l(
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
