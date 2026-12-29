"use client";
import { LuMapPin, LuExternalLink, LuInfo } from "react-icons/lu";
import { useLabels } from "./Controls";

export function VillageDetail({
  name,
  upazila,
  union,
  source,
  page,
}: {
  name: string;
  upazila: string | null;
  union: string | null;
  source: string;
  page: number | null;
}) {
  const { l, num } = useLabels();
  const hierarchy = [
    [l("জেলা", "District"), l("সিলেট", "Sylhet")],
    [l("উপজেলা", "Upazila"), upazila],
    [l("ইউনিয়ন", "Union"), union],
  ] as const;
  return (
    <section className="village-detail" aria-labelledby="village-name">
      <a
        className="village-detail-back"
        href={
          "/services?section=find&village=" +
          encodeURIComponent(name) +
          "#nearby-village-directory"
        }
      >
        {l("← গ্রামের তালিকায় ফিরুন", "← Back to village directory")}
      </a>
      <header>
        <p>
          <LuMapPin aria-hidden="true" />
          {l("জনশুমারি ২০২২", "Census 2022")}
        </p>
        <h1 id="village-name">{name}</h1>
      </header>
      <dl>
        {hierarchy.map(([label, value]) =>
          value?.trim() ? (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ) : null,
        )}
      </dl>
      <div className="village-detail-status">
        <h2>
          <LuInfo aria-hidden="true" />
          {l("বিদ্যুৎ তথ্য", "Power information")}
        </h2>
        <p>
          {l(
            "এই গ্রামের লাইভ বিদ্যুৎ তথ্য নেই।",
            "There is no live power data for this village.",
          )}
        </p>
      </div>
      <a
        href={page ? source + "#page=" + page : source}
        target="_blank"
        rel="noopener noreferrer"
      >
        <span>
          {l("জনশুমারির মূল নথি", "Original census document")}
          {page && l(" · পৃষ্ঠা ", " · Page ")}
          {page && num(page)}
        </span>
        <LuExternalLink aria-hidden="true" />
      </a>
    </section>
  );
}
