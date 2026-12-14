"use client";

import { useEffect, useState } from "react";
import { useSelectedArea } from "../selected-area";
import type { AreaStatus } from "../evidence-types";
import { formatNumber } from "../bangla";
import { useLanguage, usePlaceLabel } from "../language";
import { LuChevronDown, LuExternalLink, LuMapPin } from "../icons";
import { Button, SectionHeading, Surface } from "./ui";

const mapUrl =
  "https://www.openstreetmap.org/export/embed.html?bbox=91.826%2C24.865%2C91.915%2C24.934&layer=mapnik";
const fullMap = "https://www.openstreetmap.org/#map=13/24.8992/91.8685";

export function GlassCityMap({
  snapshot,
  fresh,
}: {
  snapshot: AreaStatus | null;
  fresh: boolean;
}) {
  const selection = useSelectedArea();
  const area = selection.area;
  const place = usePlaceLabel();
  const current =
    area && snapshot?.area?.id === area.id && snapshot.available
      ? snapshot
      : null;
  const recent = fresh ? current?.community : null;
  const [pending, setPending] = useState(false);
  const [slow, setSlow] = useState(false);
  const { locale } = useLanguage();
  const en = locale === "en";
  const [loaded, setLoaded] = useState(false);
  const heading = en ? "Sylhet city map" : "সিলেট শহরের মানচিত্র";

  useEffect(() => {
    if (!loaded || !pending) return;
    const timer = window.setTimeout(() => setSlow(true), 10000);
    return () => window.clearTimeout(timer);
  }, [loaded, pending]);
  useEffect(() => {
    const observer = new MutationObserver(() => {
      if (document.documentElement.dataset.lowData === "true") {
        setLoaded(false);
      }
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-low-data"],
    });
    return () => observer.disconnect();
  }, []);

  return (
    <Surface
      className="civic-city-map civic-section"
      aria-labelledby="city-map-title"
    >
      <div className="city-map-heading">
        <div className="city-map-title-group">
          <span className="city-map-icon" aria-hidden="true">
            <LuMapPin />
          </span>
          <div>
            <span className="city-map-kicker">
              {en ? "Geographic reference" : "ভৌগোলিক মানচিত্র"}
            </span>
            <SectionHeading id="city-map-title">{heading}</SectionHeading>
          </div>
        </div>
        <Button
          className="btn-outline city-map-toggle"
          aria-expanded={loaded}
          aria-controls="city-map-content"
          onClick={() => {
            setSlow(false);
            setPending(!loaded);
            setLoaded(!loaded);
          }}
        >
          {loaded
            ? en
              ? "Close map"
              : "মানচিত্র বন্ধ করুন"
            : en
              ? "Load interactive map"
              : "মানচিত্র চালু করুন"}
          <LuChevronDown aria-hidden="true" />
        </Button>
      </div>
      <p className="city-map-description">
        {en
          ? "Geographic reference only. This map does not show verified outages, feeder coverage or ward boundaries."
          : "এটি সিলেট শহরের সাধারণ মানচিত্র। এখানে ওয়ার্ডের সীমানা বা কোথায় বিদ্যুৎ নেই তা দেখানো হয় না।"}
      </p>
      <div id="city-map-content" hidden={!loaded}>
        {loaded && (
          <div className="city-map-frame">
            <div className="map-selection">
              <div>
                <strong>
                  {area
                    ? place(area.name_bn, area.name_en)
                    : en
                      ? "Choose an area to check reports"
                      : "রিপোর্ট দেখতে এলাকা বাছুন"}
                </strong>
                {area && (
                  <span>
                    {recent?.unique_reporters
                      ? en
                        ? `User reports from ${recent.unique_reporters} people in the last ${recent.window_minutes} minutes`
                        : `গত ${formatNumber(recent.window_minutes)} মিনিটে ${formatNumber(recent.unique_reporters)} জনের রিপোর্ট`
                      : en
                        ? "No confirmed current status"
                        : "এখন বিদ্যুৎ আছে কি না নিশ্চিত নয়"}
                  </span>
                )}
              </div>
              <Button
                className="btn-outline"
                onClick={(e) => selection.open(e.currentTarget)}
              >
                {en ? "Select area" : "এলাকা বাছুন"}
              </Button>
              {area && (
                <a href="#area-overview">
                  {en ? "View area details" : "এলাকার খবর দেখুন"}
                </a>
              )}
            </div>
            {pending && (
              <span role="status">
                {slow
                  ? en
                    ? "Map is taking longer. Try the full map link below."
                    : "দেরি হচ্ছে। নিচের লিংক থেকে পুরো মানচিত্র খুলুন।"
                  : en
                    ? "Loading map…"
                    : "মানচিত্র খুলছে…"}
              </span>
            )}
            <iframe
              onLoad={() => setPending(false)}
              title={heading}
              src={mapUrl}
              loading="lazy"
              referrerPolicy="no-referrer"
            />
          </div>
        )}
      </div>
      {!loaded && (
        <p className="city-map-hint">
          {en
            ? "Open the map to load OpenStreetMap, a third-party service."
            : "মানচিত্র চালু করলে বাইরের সেবা OpenStreetMap লোড হবে।"}
        </p>
      )}
      <div className="city-map-footer">
        <small>
          ©{" "}
          <a
            href="https://www.openstreetmap.org/copyright"
            target="_blank"
            rel="noopener noreferrer"
          >
            OpenStreetMap contributors
          </a>
        </small>
        <div className="city-map-links">
          <a href={fullMap} target="_blank" rel="noopener noreferrer">
            {en ? "Open full map" : "সম্পূর্ণ মানচিত্র দেখুন"}
            <LuExternalLink aria-hidden="true" />
          </a>
        </div>
      </div>
    </Surface>
  );
}
