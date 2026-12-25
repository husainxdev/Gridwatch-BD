"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "../navigation";
import { useLabels } from "../verdict/Controls";
import {
  contactsCheckedOn,
  searchUtilityContacts,
  toTelHref,
  utilityBoundaryNote,
} from "../sylhet-official-contacts";
import { Field, TextInput } from "./ui";

function localizePhone(value: string, en: boolean): string {
  return en
    ? value
    : value.replace(/\d/g, (digit) => "০১২৩৪৫৬৭৮৯"[Number(digit)]);
}

export function SylhetOfficialContacts() {
  const { l, en } = useLabels();
  const [params] = useSearchParams();
  const initialContact = params.get("contact") ?? "";
  const [query, setQuery] = useState(initialContact);

  useEffect(() => {
    if (initialContact) setQuery(initialContact);
  }, [initialContact]);

  const matches = useMemo(() => searchUtilityContacts(query), [query]);

  const format = new Intl.DateTimeFormat(en ? "en-GB" : "bn-BD", {
    dateStyle: "medium",
    timeZone: "Asia/Dhaka",
  });
  const date = (value: string) =>
    format.format(new Date(`${value}T12:00:00+06:00`));

  return (
    <section
      className="notice-contact-section"
      id="sylhet-contacts"
      aria-labelledby="sylhet-contact-title"
    >
      <span className="notice-section-label">{l("সহায়তা", "Support")}</span>
      <h2 id="sylhet-contact-title">
        {l("অভিযোগ ও অফিসিয়াল যোগাযোগ", "Official complaint contacts")}
      </h2>
      <p>
        {l("মূল ওয়েবপেজ দেখা হয়েছে", "Official pages checked")}:{" "}
        <time dateTime={contactsCheckedOn}>{date(contactsCheckedOn)}</time>.{" "}
        {l(utilityBoundaryNote[0], utilityBoundaryNote[1])}
      </p>

      <div className="filter-row">
        <Field
          label={l(
            "এলাকা বা বিদ্যুৎ অফিস খুঁজুন",
            "Search area or utility office",
          )}
        >
          <TextInput
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={l(
              "যেমন: গোলাপগঞ্জ, Golapganj, আম্বরখানা, S&D-1…",
              "e.g. Golapganj, গোলাপগঞ্জ, Ambarkhana, S&D-1…",
            )}
          />
        </Field>
      </div>

      {matches.length === 0 ? (
        <p role="status">
          {l(
            "এই নামে কোনো অফিস পাওয়া যায়নি। বিলে লেখা সংস্থার নাম দেখে ১৬৯৯৯, ১৬২০০ বা ১৬৮৯৯ নম্বরে কল করুন।",
            "No matching office found. Check the provider on your bill and call 16999, 16200, or 16899.",
          )}
        </p>
      ) : (
        <ul className="notice-contact-grid">
          {matches.map((item) => (
            <li key={item.id}>
              <h3>{l(item.label[0], item.label[1])}</h3>
              <p>
                <strong>{l(item.provider[0], item.provider[1])}</strong>
              </p>
              <p>
                {item.phones.map((num, index) => (
                  <span key={num}>
                    {index > 0 ? " / " : ""}
                    <a className="notice-call" href={toTelHref(num)}>
                      {localizePhone(num, en)}
                    </a>
                  </span>
                ))}
              </p>
              <p>
                {l(item.scope[0], item.scope[1])}
                {" · "}
                <a
                  href={item.source.url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {l("দপ্তরের মূল উৎস", "Official source")}
                </a>
              </p>
              <p className="notice-contact-freshness">
                {item.source.updatedOn ? (
                  <>
                    {l("উৎসে শেষ হালনাগাদ", "Source last updated")}:{" "}
                    <time dateTime={item.source.updatedOn}>
                      {date(item.source.updatedOn)}
                    </time>
                  </>
                ) : (
                  l(
                    "এই নম্বরের পাশে হালনাগাদের তারিখ নেই।",
                    "The listing gives no update date for this number.",
                  )
                )}
                {item.datedDirectory && (
                  <>
                    {" · "}
                    {l(
                      "পুরোনো দাপ্তরিক তালিকা। না পেলে পল্লী বিদ্যুৎ কল সেন্টারে মিলিয়ে নিন।",
                      "Older office directory. Confirm with the Palli Bidyut call centre if needed.",
                    )}
                  </>
                )}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
