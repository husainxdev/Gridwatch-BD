"use client";

import { useLabels } from "../verdict/Controls";
import {
  contactsCheckedOn,
  sylhetUtilityContacts,
} from "../sylhet-official-contacts";

export function SylhetOfficialContacts() {
  const { l, en } = useLabels();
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
        {l(
          "ফোন করে নম্বর পরীক্ষা করা হয়নি। তোমার অফিস নিশ্চিত না হলে বিদ্যুৎ বিলের সরবরাহকারীর নাম মিলিয়ে তার কল সেন্টার বেছে নিন। এখানে এলাকা থেকে অফিস অনুমান করা হয় না।",
          "Numbers were not call-tested. If unsure of your office, match the provider named on your bill and use its call centre. No area-to-office assignment is inferred here.",
        )}
      </p>
      <ul className="notice-contact-grid">
        {sylhetUtilityContacts.map((item) => (
          <li key={item.id}>
            <h3>{l(item.label[0], item.label[1])}</h3>
            <a className="notice-call" href={`tel:${item.phone}`}>
              {l(
                item.phone.replace(/\d/g, (n) => "০১২৩৪৫৬৭৮৯"[Number(n)]),
                item.phone,
              )}
            </a>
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
    </section>
  );
}
