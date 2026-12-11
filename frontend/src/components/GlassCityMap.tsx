"use client";

import { useEffect, useState } from "react";
import { useLanguage } from "../language";
import { LuChevronDown, LuExternalLink, LuMapPin } from "../icons";
import { Button, SectionHeading, Surface } from "./ui";

const mapUrl =
  "https://www.openstreetmap.org/export/embed.html?bbox=91.826%2C24.865%2C91.915%2C24.934&layer=mapnik";
const fullMap = "https://www.openstreetmap.org/#map=13/24.8992/91.8685";

export function GlassCityMap() {
  const { locale } = useLanguage();
  const en = locale === "en";
  const [loaded, setLoaded] = useState(false);
  const heading = en ? "Sylhet city map" : "সিলেট শহরের মানচিত্র";

  useEffect(() => {
    // Open for every visitor by default, without overriding low-data mode.
    if (document.documentElement.dataset.lowData !== "true") {
      setLoaded(true);
    }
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
          onClick={() => setLoaded((value) => !value)}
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
          : "এটি ভৌগোলিক মানচিত্র। যাচাইকৃত বিদ্যুৎ বিভ্রাট, ফিডারের আওতা বা ওয়ার্ডের সীমানা এখানে দেখানো হয় না।"}
      </p>
      <div id="city-map-content" hidden={!loaded}>
        {loaded && (
          <div className="city-map-frame">
            <iframe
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
