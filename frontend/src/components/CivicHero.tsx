import { useEffect, useState } from "react";
import { api, shortTime, type Location } from "../client";
import { LuArrowRight, LuCheck, LuZap } from "../icons";
import { useLanguage, usePlaceLabel } from "../language";
import { Link } from "../navigation";
import { useSelectedArea } from "../selected-area";
import { useSession } from "../session";
import { AreaCascade } from "./AreaCascade";
import { HomeAreaSearch } from "./HomeAreaSearch";

const divisions = [
  "সিলেট",
  "ঢাকা",
  "চট্টগ্রাম",
  "রাজশাহী",
  "খুলনা",
  "বরিশাল",
  "রংপুর",
  "ময়মনসিংহ",
];

function HomePicker({ area }: { area: Location | null }) {
  const { locale, t } = useLanguage();
  const label = usePlaceLabel();
  const { choose } = useSelectedArea();
  const [chain, setChain] = useState<Location[]>(area ? [area] : []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!area) return;
    const controller = new AbortController();
    api<{ items: Location[] }>("/api/locations/" + area.id + "/ancestors", {
      signal: controller.signal,
    })
      .then(({ items }) => {
        if (!controller.signal.aborted)
          setChain((current) =>
            current.length === 1 && current[0].id === area.id
              ? [...items, area]
              : current,
          );
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setError(t("এলাকার পূর্বসূরি লোড হয়নি।"));
      });
    return () => controller.abort();
  }, [area, t]);
  async function change(node: Location | null, next: Location[]) {
    setError("");
    setChain(next);
    if (!node || !["ward", "city_corporation", "upazila"].includes(node.kind))
      return;
    if (node.verification_status !== "verified") {
      setError(
        locale === "bn"
          ? "এলাকাটি এখনও যাচাই করা হয়নি।"
          : "This area is not verified yet.",
      );
      return;
    }
    setBusy(true);
    try {
      await choose(node.id);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      {chain.length > 0 && (
        <div className="location-breadcrumb">
          <button
            type="button"
            disabled={busy}
            onClick={() => change(null, [])}
          >
            {t("শুরু")}
          </button>
          {chain.map((node, i) => (
            <button
              type="button"
              key={node.id}
              disabled={busy}
              onClick={() => change(node, chain.slice(0, i + 1))}
            >
              {label(node.name_bn, node.name_en)}
            </button>
          ))}
        </div>
      )}
      <fieldset
        id={!area ? "quick-report" : undefined}
        disabled={busy}
        aria-busy={busy}
      >
        <AreaCascade chain={chain} onChoose={change} />
      </fieldset>
      {error && <p role="alert">{error}</p>}
      {area && (
        <div className="chosen-location" role="status">
          <strong>
            <LuCheck aria-hidden="true" />
            {locale === "bn" ? "নির্বাচিত: " : "Selected: "}
            {label(area.name_bn, area.name_en)}
          </strong>
          {area.source_url && (
            <small>
              {locale === "bn"
                ? "প্রশাসনিক পরিচয়: "
                : "Administrative details: "}
              <a href={area.source_url} target="_blank" rel="noreferrer">
                {t("মূল উৎস")} ↗
              </a>
              {area.verified_at &&
                t(" · যাচাই {0}", shortTime(area.verified_at))}
            </small>
          )}
        </div>
      )}
    </>
  );
}

export function CivicHero({ cities }: { cities?: string[] }) {
  const { locale, t } = useLanguage();
  const { user } = useSession();
  const { area } = useSelectedArea();
  const bn = locale === "bn";
  return (
    <section className="home-intro civic-hero" aria-labelledby="home-title">
      <div className="civic-hero-photo" aria-hidden="true" />
      <div className="civic-hero-content">
        <h1 id="home-title">
          {bn ? "আপনার এলাকার" : "Electricity updates"}{" "}
          <span>{bn ? "বিদ্যুতের খবর" : "in your area"}</span>
        </h1>
        <HomeAreaSearch cities={cities?.length ? cities : divisions} />
        <Link className="civic-report-link" to={user ? "/dashboard" : "/login"}>
          <LuZap aria-hidden="true" />
          {user
            ? t("আমার সংযোগের রিপোর্ট")
            : bn
              ? "প্রবেশ করে রিপোর্ট দিন"
              : "Sign in to report"}
        </Link>
        <p className="finder-hint">
          {bn
            ? "বাংলা বা ইংরেজি নাম লিখুন। ফলাফলে সিটি ও ওয়ার্ডের পরিচয় মিলিয়ে নিন।"
            : "Search in Bangla or English. Check the city and ward in the results."}
        </p>
        <HomePicker key={area?.id} area={area} />
        <Link className="btn directory-link" to="/areas">
          {bn
            ? "উপজেলা, ইউনিয়ন, গ্রাম ও মহল্লার বড় তালিকা খুঁজুন"
            : "Browse all subdistricts, unions, villages and neighbourhoods"}
          <LuArrowRight aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}
