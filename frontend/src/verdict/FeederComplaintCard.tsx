"use client";

import { LuExternalLink, LuPhone, LuZap } from "react-icons/lu";
import { FeederDetails } from "../components/FeederDetails";
import {
  sylhetUtilityContacts,
  contactsCheckedOn,
} from "../sylhet-official-contacts";
import type { Neighborhood } from "./neighborhoods";
import type { Location } from "../client";
import { useLabels } from "./Controls";

export function FeederComplaintCard({
  neighborhood,
  area,
}: {
  neighborhood?: Neighborhood;
  area?: Location;
}) {
  const { l, name } = useLabels();
  const title = area
    ? l("বিদ্যুৎ অভিযোগ ও সহায়তা", "Power complaints and help")
    : neighborhood
      ? l(
          `${neighborhood.bn} — অফিস ও অভিযোগ`,
          `${neighborhood.en} — Office & complaints`,
        )
      : l("সিলেট বিদ্যুৎ অভিযোগ ও ফিডার", "Sylhet power complaints & feeders");

  return (
    <article
      className="panel feeder-helper"
      aria-labelledby="feeder-helper-title"
    >
      <header className="feeder-helper-head">
        <h2 id="feeder-helper-title">
          <LuZap size={17} aria-hidden />
          {title}
        </h2>
      </header>
      {area && <p>{name(area)}</p>}
      {area?.verification_status === "verified" && (
        <FeederDetails key={area.id} locationId={area.id} />
      )}
      <p className="feeder-helper-note">
        {l(
          "বিলের সরবরাহকারী দেখে কল করুন। এগুলো সাধারণ কল সেন্টার, আপনার ফিডারের সরাসরি নম্বর নয়।",
          "Match the provider on your bill. These are general call centres, not direct feeder numbers.",
        )}
      </p>
      <div className="feeder-helplines">
        {sylhetUtilityContacts
          .filter((item) => item.id === "bpdb" || item.id === "palli")
          .map((item) => (
            <div key={item.id}>
              <a className="feeder-call-btn" href={"tel:" + item.phone}>
                <LuPhone aria-hidden />
                <span>
                  <small>{l(item.label[0], item.label[1])}</small>
                  <strong>
                    {l(
                      item.phone.replace(/\d/g, (n) => "০১২৩৪৫৬৭৮৯"[Number(n)]),
                      item.phone,
                    )}
                  </strong>
                </span>
              </a>
            </div>
          ))}
      </div>
      <a
        className="feeder-portal-link"
        href={sylhetUtilityContacts[0].source.url}
        target="_blank"
        rel="noreferrer"
      >
        {l("বিদ্যুৎ বিভাগের তালিকা", "Power Division directory")} ·{" "}
        {contactsCheckedOn} <LuExternalLink aria-hidden />
      </a>
      <a className="feeder-portal-link" href="/notices#sylhet-contacts">
        {l("সিলেটের অভিযোগ কেন্দ্রগুলো", "Sylhet complaint desks")}
      </a>
      <p className="feeder-disclaimer">
        {l(
          "বিলে লেখা বিদ্যুৎ অফিস ও গ্রাহক নম্বর দেখে কল করলে দ্রুত সমাধান পাওয়া যায়।",
          "Check your electricity bill for your exact division and consumer number before calling.",
        )}
      </p>
    </article>
  );
}
