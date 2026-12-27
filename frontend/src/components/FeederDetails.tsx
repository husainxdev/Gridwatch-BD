"use client";
import { useState } from "react";
import { useLanguage } from "../language";
import { shortTime } from "../client";
import { usePolling } from "../polling";
import { Button } from "./ui";
type ReviewedFeeder = {
  id: string;
  feeder_name: string;
  office_name: string;
  coverage_description: string;
  source_url: string;
  verified_at: string;
};

export function FeederDetails({ locationId }: { locationId: string }) {
  const { locale } = useLanguage();
  const copy = (bn: string, en: string) => (locale === "bn" ? bn : en);
  const [open, setOpen] = useState(false);
  const feeders = usePolling<ReviewedFeeder[]>(
    open ? `/api/locations/${encodeURIComponent(locationId)}/feeders` : null,
    "public",
  );
  return (
    <details
      className="explorer-source"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>{copy("ফিডারের তথ্য", "Feeder information")}</summary>
      {open && (
        <>
          {feeders.loading ? (
            <p role="status">
              {copy("ফিডারের তথ্য খোঁজা হচ্ছে…", "Loading feeders…")}
            </p>
          ) : feeders.error || feeders.stale ? (
            <>
              <p role="status">
                {copy(
                  "ফিডারের তথ্য যাচাই করা যায়নি।",
                  "Feeder information could not be checked.",
                )}
              </p>
              <Button
                type="button"
                className="btn-sm btn-outline"
                onClick={() => void feeders.refresh()}
              >
                {copy("আবার চেষ্টা করুন", "Retry")}
              </Button>
            </>
          ) : feeders.data?.length ? (
            <ul>
              {feeders.data.map((feeder) => (
                <li key={feeder.id}>
                  <strong>{feeder.feeder_name}</strong>
                  <p>
                    {feeder.office_name} · {feeder.coverage_description}
                  </p>
                  <p>
                    {copy("যাচাই হয়েছে", "Reviewed")} ·{" "}
                    <time dateTime={feeder.verified_at}>
                      {shortTime(feeder.verified_at)}
                    </time>
                  </p>
                  <a href={feeder.source_url} target="_blank" rel="noreferrer">
                    {copy("মূল উৎস", "Original source")}
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <p>
              {copy(
                "ফিডার যাচাই বাকি। ওয়ার্ডের নাম দিয়ে ফিডার ধরে নেওয়া যায় না।",
                "Feeder verification is pending. A ward name alone does not identify its feeder.",
              )}
            </p>
          )}
        </>
      )}
    </details>
  );
}
