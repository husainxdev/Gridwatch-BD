import { useState, useEffect } from "react";
import { usePlaceLabel, useTranslations } from "../language";
import { Link } from "../navigation";
import { LuArrowRight, LuMapPin } from "../icons";
import { api, type Page } from "../client";
import type { DirectoryPlace } from "../AreaDirectory";

function suggestableAncestor(place: DirectoryPlace): {
  label: string;
  query: string;
} | null {
  const priority = [
    "ward_segment",
    "ward",
    "upazila",
    "city_corporation",
    "district",
  ];
  for (const kind of priority) {
    const match = [...place.ancestors]
      .reverse()
      .find((node) => node.kind === kind && node.name.trim());
    if (match) {
      const label = match.name.trim();
      const query = label.replace(/^Ward\s+No\.?\s*0*(\d+)$/i, "Ward $1");
      return { label, query };
    }
  }
  return null;
}

export function DirectoryMatches({
  term,
  attempt,
  showLink,
  onSelectQuery,
}: {
  term: string;
  attempt: number;
  showLink: boolean;
  onSelectQuery?: (query: string) => void;
}) {
  const t = useTranslations();
  const placeLabel = usePlaceLabel();
  const [historical, setHistorical] = useState<DirectoryPlace[]>([]);
  const [historicalError, setHistoricalError] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    setHistorical([]);
    setHistoricalError(false);
    if (!term) return () => controller.abort();
    const timer = setTimeout(() => {
      api<Page<DirectoryPlace>>(
        `/api/directory?branch=census2022&search=${encodeURIComponent(term)}&page_size=3`,
        { signal: controller.signal },
      )
        .then((data) => {
          if (!controller.signal.aborted) setHistorical(data.items);
        })
        .catch(() => {
          if (!controller.signal.aborted) setHistoricalError(true);
        });
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [term, attempt]);
  return (
    <>
      {term && historical.length > 0 && (
        <section
          className="finder-historical"
          aria-label={t("গ্রাম ও মহল্লার পরিচয়")}
        >
          <h3>{t("গ্রাম ও মহল্লার তালিকায় পাওয়া গেছে")}</h3>
          <p>
            {t(
              "২০২২ সালের পরিচয়। বর্তমান বিদ্যুৎ রিপোর্ট দেওয়ার এলাকা হিসেবে যাচাই করা হয়নি।",
            )}
          </p>
          <ul>
            {historical.map((place) => {
              const parent = suggestableAncestor(place);
              return (
                <li key={place.id}>
                  <Link
                    to={`/areas?branch=census2022&search=${encodeURIComponent(place.name_en || place.name_bn || term)}`}
                  >
                    <LuMapPin aria-hidden="true" />
                    <span>
                      <strong>
                        {placeLabel(place.name_bn, place.name_en)}
                      </strong>
                      <small>
                        {place.ancestors.map((node) => node.name).join(" › ")}
                      </small>
                    </span>
                    <LuArrowRight aria-hidden="true" />
                  </Link>
                  {onSelectQuery && parent && (
                    <button
                      type="button"
                      className="btn btn-outline directory-parent-pick"
                      onClick={() => onSelectQuery(parent.query)}
                    >
                      {t("সংশ্লিষ্ট এলাকা খুঁজুন: {0}", parent.label)}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {term && showLink && (
        <Link
          className="directory-discovery"
          to={`/areas?search=${encodeURIComponent(term)}`}
        >
          <span>
            {historicalError
              ? t("গ্রাম ও মহল্লার সেবায় সংযোগ হয়নি।")
              : t("আরও এলাকা ও পরিচয় দেখুন।")}{" "}
            {t("সব তালিকায় খুঁজুন")}
          </span>
          <LuArrowRight aria-hidden="true" />
        </Link>
      )}
    </>
  );
}
