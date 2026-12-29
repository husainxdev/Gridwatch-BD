import type { DirectoryPlace } from "../AreaDirectory";
import { usePlaceLabel, useTranslations } from "../language";
import { formatNumber } from "../bangla";
import {
  LuMapPin,
  LuCircleCheck,
  LuArrowRight,
  LuZap,
  LuExternalLink,
} from "../icons";
import { Link } from "../navigation";
import { FeederDetails } from "./FeederDetails";

export function DirectoryCard({
  place,
  title,
  typeLabel,
  browse,
}: {
  place: DirectoryPlace;
  title: string;
  typeLabel: string;
  browse: (id: string, branch: string) => void;
}) {
  const t = useTranslations();
  const placeLabel = usePlaceLabel();
  const historical = place.branch === "census2022";
  const locationId = !historical && place.reportable ? place.location_id : null;
  return (
    <li className="explorer-card">
      <div className="explorer-card-top">
        <span className="explorer-place-icon">
          <LuMapPin aria-hidden="true" />
        </span>
        <div className="explorer-identity">
          <h3>{title}</h3>
          <span className="explorer-type">
            {typeLabel}
            {place.name_en && title !== place.name_en
              ? ` · ${place.name_en}`
              : ""}
          </span>
        </div>
      </div>
      <p className="explorer-path">
        {place.ancestors.map((node) => placeLabel(node.name)).join(" › ") ||
          t("সিলেট বিভাগের তালিকা")}
      </p>
      <span
        className={`explorer-status ${historical ? "historical" : place.reportable ? "checked" : "pending"}`}
      >
        {historical ? (
          t("২০২২ সালের তালিকা")
        ) : place.reportable ? (
          <>
            <LuCircleCheck aria-hidden="true" />
            {t(" প্রশাসনিক পরিচয় যাচাইকৃত")}
          </>
        ) : (
          t("পরিচয় যাচাই বাকি")
        )}
      </span>
      {historical && (
        <p className="explorer-card-note">
          {t(
            "ঐতিহাসিক এলাকার পরিচয়; বর্তমান বিদ্যুৎ রিপোর্টের সঙ্গে যুক্ত নয়।",
          )}
        </p>
      )}
      {(place.children_count > 0 || locationId) && (
        <div className="explorer-card-actions">
          {place.children_count > 0 && (
            <button
              type="button"
              onClick={() => browse(place.id, place.branch)}
            >
              {t("উপ-এলাকা (")}
              {formatNumber(place.children_count)})
              <LuArrowRight aria-hidden="true" />
            </button>
          )}
          {locationId && (
            <Link
              className="explorer-power-link"
              to={`/?location_id=${locationId}`}
            >
              <LuZap aria-hidden="true" />
              {t("বিদ্যুৎ তথ্য দেখুন")}
            </Link>
          )}
        </div>
      )}
      <div className="explorer-more">
        <details className="explorer-source">
          <summary>{t("পরিচয় ও মূল উৎস")}</summary>
          <p>
            {historical
              ? t(
                  "জনশুমারি ২০২২ · উৎস নথির পৃষ্ঠা {0}। প্রতিটি পৃষ্ঠার সঙ্গে মিল পুনরায় যাচাই করা হয়নি।",
                  place.pdf_page_claimed,
                )
              : place.reportable
                ? t(
                    "এই নাম সরকারি উৎসের সঙ্গে মিলেছে। প্রশাসনিক পরিচয় থেকে বিদ্যুৎ সরবরাহের সীমানা নির্ধারণ করা হয় না।",
                  )
                : t(
                    "মূল তালিকায় এই নাম আছে; বর্তমান প্রশাসনিক পরিচয় যাচাই বাকি থাকায় রিপোর্ট দেওয়া যাবে না।",
                  )}
          </p>
          <a href={place.source_url} target="_blank" rel="noopener noreferrer">
            {historical ? t("জনশুমারির মূল নথি") : t("সরকারি উৎস খুলুন")}
            <LuExternalLink aria-hidden="true" />
          </a>
        </details>
        {locationId && <FeederDetails locationId={locationId} />}
      </div>
    </li>
  );
}
