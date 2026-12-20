"use client";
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
  const total = archive.offices.reduce(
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
      <div className="office-notice-grid">
        {archive.offices.map((office) => (
          <details key={office.id}>
            <summary>
              <strong>{l(names[office.id] ?? office.name, office.name)}</strong>
              <span className="office-notice-count">
                {num(office.items.length)} {l("টি", "entries")}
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
