"use client";
import { useEffect, useState } from "react";

type Ward = { id: string; name_bn: string; name_en: string | null };
type Reading = {
  id: string;
  available: boolean;
  checked?: number | null;
  on?: number | null;
  off?: number | null;
  lowConfidence?: boolean;
  next?: { start: string; end: string; title: string; url: string } | null;
};

export function NearbyWardCompare({
  en,
  selectedId,
}: {
  en: boolean;
  selectedId?: string;
}) {
  const [wards, setWards] = useState<Ward[]>([]);
  const [left, setLeft] = useState("");
  const [third, setThird] = useState("");
  const [right, setRight] = useState("");
  const [readings, setReadings] = useState<Reading[]>([]);
  const [requested, setRequested] = useState<string[]>([]);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [loading, setLoading] = useState(false);
  const l = (bn: string, eng: string) => (en ? eng : bn);
  const label = (ward: Ward) =>
    en ? (ward.name_en ?? ward.name_bn) : ward.name_bn;
  const count = (n: number) => n.toLocaleString(en ? "en-GB" : "bn-BD");
  const time = (t: string | number) =>
    new Date(t).toLocaleTimeString(en ? "en-GB" : "bn-BD", {
      timeZone: "Asia/Dhaka",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
  useEffect(() => {
    if (wards.length) return;
    const controller = new AbortController();
    void fetch("/nearby-evidence", { signal: controller.signal })
      .then(async (r) => {
        if (!r.ok) throw new Error();
        const value = (await r.json()) as { wards: Ward[] };
        if (controller.signal.aborted) return;
        if (!value.wards.length) throw new Error();
        setWards(value.wards);
        if (selectedId && value.wards.some((w) => w.id === selectedId))
          setLeft(selectedId);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      });
    return () => controller.abort();
  }, [wards.length, selectedId, attempt]);
  useEffect(() => {
    if (!requested.length) return;
    const controller = new AbortController();
    const params = new URLSearchParams();
    requested.forEach((id) => params.append("id", id));
    void fetch("/nearby-evidence?" + params, { signal: controller.signal })
      .then(async (r) => {
        if (!r.ok) throw new Error();
        const value = (await r.json()) as { evidence: Reading[] };
        if (!controller.signal.aborted) setReadings(value.evidence);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [requested]);
  const canCompare =
    !!left && !!right && left !== right && third !== left && third !== right;
  return (
    <section
      className="nearby-ward-compare"
      aria-labelledby="nearby-compare-title"
    >
      <div className="nearby-compare-heading">
        <h4 id="nearby-compare-title">
          {l(
            "দুই বা তিন ওয়ার্ডের বিদ্যুৎ তুলনা",
            "Power across two or three wards",
          )}
        </h4>
        {wards.length > 0 && (
          <span>
            {count(wards.length)} {l("যাচাই করা ওয়ার্ড", "verified wards")}
          </span>
        )}
      </div>
      <p>
        {l(
          "ওয়ার্ড বেছে সাম্প্রতিক রিপোর্ট ও ঘোষিত বন্ধের নোটিশ পাশাপাশি দেখুন।",
          "Choose wards to compare recent reports and published outage notices.",
        )}
      </p>
      {!wards.length && !error && (
        <p aria-live="polite">
          {l("ওয়ার্ডের তালিকা আসছে…", "Loading ward list…")}
        </p>
      )}
      {!!wards.length && (
        <form
          onChange={() => {
            setRequested([]);
            setReadings([]);
            setError(false);
            setLoading(false);
          }}
          onSubmit={(event) => {
            event.preventDefault();
            if (!canCompare) return;
            setError(false);
            setReadings([]);
            setLoading(true);
            setRequested([left, right, third].filter(Boolean));
          }}
        >
          <label>
            {l("প্রথম ওয়ার্ড", "First ward")}
            <select value={left} onChange={(e) => setLeft(e.target.value)}>
              <option value="">{l("বেছে নিন", "Select")}</option>
              {wards.map((ward) => (
                <option
                  key={ward.id}
                  value={ward.id}
                  disabled={ward.id === right || ward.id === third}
                >
                  {label(ward)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {l("দ্বিতীয় ওয়ার্ড", "Second ward")}
            <select value={right} onChange={(e) => setRight(e.target.value)}>
              <option value="">{l("বেছে নিন", "Select")}</option>
              {wards.map((ward) => (
                <option
                  key={ward.id}
                  value={ward.id}
                  disabled={ward.id === left || ward.id === third}
                >
                  {label(ward)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {l("তৃতীয় ওয়ার্ড (ঐচ্ছিক)", "Third ward (optional)")}
            <select value={third} onChange={(e) => setThird(e.target.value)}>
              <option value="">{l("বাদ দিন", "None")}</option>
              {wards.map((w) => (
                <option
                  key={w.id}
                  value={w.id}
                  disabled={w.id === left || w.id === right}
                >
                  {label(w)}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" disabled={!canCompare || loading}>
            {l("তুলনা দেখুন", "Compare")}
          </button>
        </form>
      )}
      {error && (
        <p role="status">
          {l("তথ্য পাওয়া যায়নি।", "Information unavailable.")}{" "}
          {!wards.length && (
            <button
              type="button"
              onClick={() => {
                setError(false);
                setAttempt((i) => i + 1);
              }}
            >
              {l("আবার চেষ্টা করুন", "Retry")}
            </button>
          )}
        </p>
      )}
      {loading && (
        <p role="status">{l("ওয়ার্ডের তথ্য দেখা হচ্ছে…", "Checking wards…")}</p>
      )}
      {!!readings.length && (
        <div className="nearby-ward-results" aria-live="polite">
          {readings.map((reading, index) => {
            const ward = wards.find((candidate) => candidate.id === reading.id);
            return (
              <section key={reading.id}>
                <span className="nearby-ward-result-index">
                  {index === 0
                    ? l("প্রথম এলাকা", "First area")
                    : index === 1
                      ? l("দ্বিতীয় এলাকা", "Second area")
                      : l("তৃতীয় এলাকা", "Third area")}
                </span>
                <h4>{ward ? label(ward) : reading.id}</h4>
                {!reading.available ? (
                  <p>
                    {l(
                      "এখন তথ্য পাওয়া যায়নি",
                      "Information currently unavailable",
                    )}
                  </p>
                ) : (
                  <>
                    {reading.on != null &&
                    reading.off != null &&
                    reading.on + reading.off > 0 ? (
                      <>
                        <dl className="nearby-ward-report-counts">
                          <div>
                            <dt>{l("আছে বলেছেন", "Reported on")}</dt>
                            <dd>{count(reading.on)}</dd>
                          </div>
                          <div>
                            <dt>{l("নেই বলেছেন", "Reported off")}</dt>
                            <dd>{count(reading.off)}</dd>
                          </div>
                        </dl>
                        <p>
                          {reading.checked &&
                            l("সর্বশেষ রিপোর্ট ", "Latest report ") +
                              time(reading.checked)}
                          {reading.lowConfidence &&
                            " · " +
                              l("অবস্থা নিশ্চিত নয়", "Status unconfirmed")}
                        </p>
                      </>
                    ) : (
                      <p>
                        {l(
                          "সাম্প্রতিক রিপোর্ট নেই। বিদ্যুতের অবস্থা নিশ্চিত নয়।",
                          "No recent reports. Power status is unconfirmed.",
                        )}
                      </p>
                    )}
                    {reading.next ? (
                      <p>
                        <a
                          href={reading.next.url}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          {reading.next.title}
                        </a>
                        {": " +
                          time(reading.next.start) +
                          "–" +
                          time(reading.next.end)}
                      </p>
                    ) : (
                      <p>
                        {l(
                          "পরের যাচাই করা নোটিশ পাওয়া যায়নি।",
                          "No verified upcoming notice found.",
                        )}
                      </p>
                    )}
                  </>
                )}
                <a href={"/?location_id=" + encodeURIComponent(reading.id)}>
                  {l("ওয়ার্ডের পুরো তথ্য", "Full ward details")}
                </a>
              </section>
            );
          })}
        </div>
      )}
    </section>
  );
}
