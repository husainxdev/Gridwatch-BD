"use client";
import { bst } from "./verdict/status-summary";
import { forecastWindow, weatherStatus } from "./weather-status";
import { useEffect, useState } from "react";
import { LuCloudRain, LuCloudLightning, LuExternalLink } from "react-icons/lu";
import { usePageRevision } from "./navigation";
import { useLabels } from "./verdict/Controls";
import { useWeatherForecast } from "./useWeatherForecast";
import { Button, PageBanner, PageHeading, Surface } from "./components/ui";

export default function Weather() {
  const { en, l, num } = useLabels();
  const [retry, setRetry] = useState(0);
  const revision = usePageRevision();
  const { data, loading, received, failed } = useWeatherForecast(
    revision + retry,
  );
  const [now, setNow] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);
  const clock = Math.max(received, now);
  const stale = weatherStatus(received, failed, clock) === "stale";
  const rows = forecastWindow(data, clock, 24);
  const time = new Intl.DateTimeFormat(en ? "en-GB" : "bn-BD", {
    timeZone: "Asia/Dhaka",
    weekday: "short",
    hourCycle: "h23",
    hour: "2-digit",
    minute: "2-digit",
  });
  return (
    <>
      <PageBanner className="weather-heading">
        <PageHeading>
          <LuCloudRain aria-hidden /> {l("সিলেটের আবহাওয়া", "Sylhet weather")}
        </PageHeading>
        <p>
          {l(
            "আগামী ২৪ ঘণ্টায় বৃষ্টির সম্ভাবনা ও বজ্রঝড়ের পূর্বাভাস। এ থেকে বিদ্যুৎ কখন যাবে তা জানা যায় না।",
            "Hourly rain and storm forecasts for the next 24 hours. These do not predict power cuts.",
          )}
        </p>
        <div className="inline-actions">
          <a href="https://open-meteo.com/">
            Open-Meteo <LuExternalLink aria-hidden />
          </a>
          <a href="https://www.bmd.gov.bd/web/en/warning">
            {l("আবহাওয়া অধিদপ্তরের সতর্কতা", "BMD warnings")}{" "}
            <LuExternalLink aria-hidden />
          </a>
        </div>
      </PageBanner>
      <Surface className="panel" aria-busy={loading}>
        {!!received && (
          <p role="status">
            {l("শেষ যাচাই", "Last checked")} ·{" "}
            {bst(new Date(received).toISOString(), en)}{" "}
            {stale && rows.length > 0 && (
              <>
                {l("পুরোনো তথ্য", "Stale")}{" "}
                <Button
                  disabled={loading}
                  onClick={() => setRetry((v) => v + 1)}
                >
                  {l("আবার চেষ্টা করুন", "Retry")}
                </Button>
              </>
            )}
          </p>
        )}
        {loading && !rows.length ? (
          <p role="status">{l("পূর্বাভাস আসছে…", "Loading forecast…")}</p>
        ) : !rows.length ? (
          <div role="status" className="inline-actions">
            {l("আবহাওয়ার তথ্য পাওয়া যায়নি।", "Forecast unavailable.")}
            <Button onClick={() => setRetry((v) => v + 1)}>
              {l("আবার চেষ্টা করুন", "Retry")}
            </Button>
          </div>
        ) : (
          <table className="forecast">
            <caption>
              {l(
                "ঘণ্টা শেষের সময় · বাংলাদেশ সময়",
                "Hour ending · Bangladesh time",
              )}
            </caption>
            <thead>
              <tr>
                <th scope="col">{l("সময়", "Time")}</th>
                <th scope="col">{l("বৃষ্টির সম্ভাবনা", "Rain chance")}</th>
                <th scope="col">{l("বজ্রঝড়", "Thunderstorms")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.time}>
                  <th scope="row">
                    <time dateTime={new Date(row.time).toISOString()}>
                      {time.format(row.time)}
                    </time>
                  </th>
                  <td>
                    {row.rain === null ? (
                      l("তথ্য নেই", "Unknown")
                    ) : (
                      <div className="rain-chance">
                        <meter
                          min={0}
                          max={100}
                          value={row.rain}
                          aria-label={l("বৃষ্টির সম্ভাবনা", "Rain chance")}
                        />
                        {num(row.rain)}%
                      </div>
                    )}
                  </td>
                  <td>
                    {row.storm === null ? (
                      l("তথ্য নেই", "Unknown")
                    ) : row.storm ? (
                      <span className="badge badge-warning">
                        <LuCloudLightning aria-hidden />
                        {l("সম্ভাবনা আছে", "Forecast")}
                      </span>
                    ) : (
                      l("পূর্বাভাস নেই", "Not forecast")
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Surface>
    </>
  );
}
