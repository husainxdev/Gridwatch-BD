"use client";
import { useState } from "react";
import archive from "./sylhet-office-notices.json";
import { useLabels } from "./verdict/Controls";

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
      className="office-notice-archive"
      id="sylhet-offices"
      aria-labelledby="sylhet-office-title"
    >
      <h2 id="sylhet-office-title">
        {l("সিলেটের বিদ্যুৎ অফিসের নোটিশ", "Sylhet utility notice boards")}
      </h2>
      <p>
        {num(archive.offices.length)} {l("অফিস", "offices")} · {num(total)}{" "}
        {l("সংগৃহীত প্রকাশিত এন্ট্রি", "collected published entries")} ·{" "}
        {l("শেষ যাচাই", "Last checked")} {date} (ঢাকা)
      </p>
      <p>
        {l(
          "আর্কাইভের নোটিশ বর্তমান বিদ্যুৎ-অবস্থা জানায় না।",
          "Archive notices do not show current power status.",
        )}
      </p>
      <a href="/offline.html?saved">
        {l(
          "কম ডেটায় সংরক্ষিত সূচি দেখুন",
          "View saved schedules in low-data mode",
        )}
      </a>
      <input
        type="search"
        className="input input-bordered"
        style={{ width: "100%", marginBlock: 12 }}
        aria-label={l("দপ্তর বা ফিডার খুঁজুন", "Search offices or feeders")}
        placeholder={l(
          "দপ্তর, ফিডার বা নোটিশের শিরোনাম খুঁজুন",
          "Office, feeder or notice title",
        )}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      <p role="status">
        {matches.length
          ? l(
              "মিলেছে " + num(matches.length) + "টি দপ্তর",
              "Matching offices: " + matches.length,
            )
          : l(
              "প্রকাশিত তালিকায় মিল পাওয়া যায়নি। ফিডার সংযোগ নিশ্চিত করা যায়নি।",
              "No matching record. Feeder mapping is unconfirmed.",
            )}
      </p>
      <div className="office-notice-grid">
        {matches.map((office) => (
          <details key={office.id + term} open={!!term}>
            <summary>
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
