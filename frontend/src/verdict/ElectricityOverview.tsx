import { ElectricityFacts } from "../components/ElectricityFacts";
import type { AreaStatus } from "../evidence-types";
import { shortTime } from "../client";
import { useLabels } from "./Controls";

export function ElectricityOverview({
  data,
  now,
}: {
  data: AreaStatus | null;
  now: number;
}) {
  const { l, name } = useLabels();
  // End at midnight in Bangladesh after today and the following six days.
  const day = 86400000;
  const offset = 6 * 3600000;
  const until = (Math.floor((now + offset) / day) + 7) * day - offset;
  const schedules =
    data?.available &&
    data.instance_mode === "pilot" &&
    data.notice_source_status.state === "verified_notice"
      ? data.schedules.items.filter(
          (item) =>
            !item.is_demo &&
            item.status !== "cancelled" &&
            Date.parse(item.ends_at) > now &&
            Date.parse(item.starts_at) < until,
        )
      : [];
  return (
    <div id="electricity-overview">
      {data && schedules.length ? (
        <section className="panel week-notices">
          <h2 className="panel-title">
            {name(data.area)} ·{" "}
            {l(
              "আজসহ সাত দিনের ঘোষিত বন্ধ",
              "Announced interruptions over the next seven days",
            )}
          </h2>
          {schedules.slice(0, 3).map((item) => (
            <article key={item.id}>
              <strong>{item.notice.title}</strong>
              <p>
                {shortTime(item.starts_at)} – {shortTime(item.ends_at)}
              </p>
              <p>{item.coverage_label}</p>
            </article>
          ))}
          <a href={"/notices?location_id=" + data.area.id}>
            {l("এলাকার সব নোটিশ দেখুন", "View all area notices")} ↗
          </a>
        </section>
      ) : (
        <ElectricityFacts showTrend />
      )}
    </div>
  );
}
