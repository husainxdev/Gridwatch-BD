"use client";
import { LuMapPin, LuExternalLink, LuInfo } from "react-icons/lu";
import { useLabels } from "./Controls";

export function VillageDetail({
  name,
  upazila,
  union,
  source,
}: {
  name: string;
  upazila: string | null;
  union: string | null;
  source: string;
}) {
  const { l } = useLabels();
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
        <div>
          <dt>{l("জেলা", "District")}</dt>
          <dd>{l("সিলেট", "Sylhet")}</dd>
        </div>
        {upazila && (
          <div>
            <dt>{l("উপজেলা", "Upazila")}</dt>
            <dd>{upazila}</dd>
          </div>
        )}
        {union && (
          <div>
            <dt>{l("ইউনিয়ন", "Union")}</dt>
            <dd>{union}</dd>
          </div>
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
      <a href={source} target="_blank" rel="noopener noreferrer">
        {l("জনশুমারির মূল পাতা দেখুন", "View original census page")}
        <LuExternalLink aria-hidden="true" />
      </a>
    </section>
  );
}
