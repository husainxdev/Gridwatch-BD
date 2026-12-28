import { SkeletonLine } from "../components/Skeleton";
import { LuUsers } from "react-icons/lu";
import { useLabels } from "./Controls";
import type { CommunitySummary } from "../evidence-types";
import { Link } from "../navigation";
import { bst } from "./status-summary";

export function ReportBreakdown({
  community,
  loading,
  stale,
  available,
  href,
  observed,
  confidence,
}: {
  community?: CommunitySummary;
  loading: boolean;
  stale: boolean;
  available: boolean;
  href: string;
  observed: string;
  confidence: string | null;
}) {
  const { en, l, num } = useLabels();
  const on = community?.with_power;
  const off = community?.without_power;
  const unique = community?.unique_reporters;
  const valid = (n: unknown): n is number =>
    typeof n === "number" && Number.isSafeInteger(n) && n >= 0;
  const counts =
    valid(on) && valid(off) && valid(unique) && on + off > 0
      ? { on, off, unique, total: on + off }
      : null;
  const minutes = community?.window_minutes ?? 30;
  const end = bst(community?.window_end, en);
  const agreement = counts ? Math.max(counts.on, counts.off) / counts.total : 0;
  const note = stale
    ? l(
        "আগের রিপোর্ট · এখনকার অবস্থা অনিশ্চিত",
        "Previous reports · current status unknown",
      )
    : !available
      ? l("রিপোর্ট যাচাই করা যায়নি", "Reports could not be verified")
      : !counts
        ? l("সাম্প্রতিক রিপোর্ট পাওয়া যায়নি", "No recent reports available")
        : counts.total < 3 || counts.unique < 3
          ? l("সিদ্ধান্তের জন্য আরও রিপোর্ট দরকার", "More reports needed")
          : agreement < 0.6
            ? l("রিপোর্টে মতভেদ আছে", "Mixed reports")
            : !confidence
              ? l("যথেষ্ট নির্ভরযোগ্য তথ্য নেই", "Insufficient confidence")
              : l("নির্ভরযোগ্যতা", "Confidence") + " · " + confidence;
  return (
    <section className="report-breakdown" aria-labelledby="reports-heading">
      <h2 id="reports-heading">
        <LuUsers aria-hidden size={21} />
        {l("এলাকার রিপোর্ট", "Area reports")}
      </h2>
      {loading && !community ? (
        <p role="status">
          <SkeletonLine />
          {l("রিপোর্ট খোঁজা হচ্ছে…", "Checking reports…")}
        </p>
      ) : (
        <>
          {counts && (
            <>
              <div className="report-tally">
                <strong>
                  {num(counts.total)} {l("রিপোর্ট", "reports")}
                </strong>
                <span>
                  {num(counts.unique)} {l("জন", "reporters")} · {num(minutes)}{" "}
                  {l("মিনিট", "min")}
                </span>
              </div>
              <div className="report-split" aria-hidden="true">
                <span
                  style={{ width: (100 * counts.on) / counts.total + "%" }}
                />
              </div>
              <dl>
                <div>
                  <dt>{l("বিদ্যুৎ আছে", "Power on")}</dt>
                  <dd>{num(counts.on)}</dd>
                </div>
                <div>
                  <dt>{l("বিদ্যুৎ নেই", "Power off")}</dt>
                  <dd>{num(counts.off)}</dd>
                </div>
              </dl>
            </>
          )}
          <p>{note}</p>
          {observed && (
            <small>
              {l("শেষ পর্যবেক্ষণ", "Last observed")} · {observed}
            </small>
          )}
          {!observed && end && (
            <small>
              {l("সময়সীমার শেষ", "Window ended")} · {end}
            </small>
          )}
          <details>
            <summary>{l("কীভাবে হিসাব করি", "How we assess reports")}</summary>
            <p>
              {l(
                `${num(minutes)} মিনিটে অন্তত ৩ জনের ৩টি রিপোর্ট প্রয়োজন। ৬০% একমত হলে ৩–৪ রিপোর্টে নির্ভরযোগ্যতা কম, ৫ বা তার বেশি হলে মাঝারি। ১০ বা তার বেশি রিপোর্টে অন্তত ৭৫% একমত হলে উচ্চ। পুরোনো বা অপর্যাপ্ত তথ্য থেকে সিদ্ধান্ত দেওয়া হয় না।`,
                `At least 3 reports from 3 people in ${minutes} minutes. With 60% agreement, confidence is low for 3–4 reports and medium for 5 or more. High requires 10 or more reports and 75% agreement. Stale or insufficient evidence cannot establish status.`,
              )}
            </p>
          </details>
        </>
      )}
      <Link to={href}>{l("রিপোর্ট দেখুন", "View reports")} →</Link>
    </section>
  );
}
