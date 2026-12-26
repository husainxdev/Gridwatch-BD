"use client";

import { LuExternalLink, LuPhone, LuZap } from "react-icons/lu";
import { SYLHET_HELPLINES, type Neighborhood } from "./neighborhoods";
import { useLabels } from "./Controls";

export function FeederComplaintCard({
  neighborhood,
}: {
  neighborhood?: Neighborhood;
}) {
  const { l } = useLabels();
  const title = neighborhood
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
      {neighborhood ? (
        <div className="feeder-helper-meta">
          <p className="feeder-division">
            <strong>
              {l(neighborhood.division_bn, neighborhood.division_en)}
            </strong>
            <span>{l(neighborhood.feeders_bn, neighborhood.feeders_en)}</span>
          </p>
          <a
            className="feeder-portal-link"
            href={neighborhood.portal_url}
            target="_blank"
            rel="noreferrer"
          >
            {l("অফিসিয়াল নোটিশ বোর্ড", "Official notice board")}{" "}
            <LuExternalLink size={14} aria-hidden />
          </a>
        </div>
      ) : (
        <p className="feeder-helper-note">
          {l(
            "উপরে এলাকা বাছলে সম্ভাব্য বিপিডিবি বিভাগ ও ফিডার দেখাবে। সরাসরি অভিযোগ করতে নিচের নম্বরে কল করুন।",
            "Select a Sylhet neighborhood above to see its likely BPDB division and feeders, or call a helpline below.",
          )}
        </p>
      )}
      <div className="feeder-helplines">
        {SYLHET_HELPLINES.map((item) => (
          <a
            key={item.tel}
            className="feeder-call-btn"
            href={`tel:${item.tel}`}
          >
            <LuPhone size={15} aria-hidden />
            <span>
              <small>{l(item.label_bn, item.label_en)}</small>
              <strong className="tabular">
                {l(item.display_bn, item.display_en)}
              </strong>
            </span>
          </a>
        ))}
      </div>
      <p className="feeder-disclaimer">
        {l(
          "বিলে লেখা বিদ্যুৎ অফিস ও গ্রাহক নম্বর দেখে কল করলে দ্রুত সমাধান পাওয়া যায়।",
          "Check your electricity bill for your exact division and consumer number before calling.",
        )}
      </p>
    </article>
  );
}
