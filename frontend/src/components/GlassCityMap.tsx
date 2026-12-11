"use client";

import { useState } from "react";
import { useLanguage } from "../language";
import { LuMapPin } from "../icons";
import { Button, SectionHeading, Surface } from "./ui";

const mapUrl =
  "https://www.openstreetmap.org/export/embed.html?bbox=91.826%2C24.865%2C91.915%2C24.934&layer=mapnik";
const fullMap = "https://www.openstreetmap.org/#map=13/24.8992/91.8685";

export function GlassCityMap() {
  const { locale } = useLanguage();
  const en = locale === "en";
  const [loaded, setLoaded] = useState(false);
  const heading = en ? "Sylhet city map" : "সিলেট শহরের মানচিত্র";
  return (
    <Surface
      className="civic-city-map civic-section"
      aria-labelledby="city-map-title"
    >
      <div className="city-map-heading">
        <SectionHeading id="city-map-title">
          <LuMapPin aria-hidden="true" /> {heading}
        </SectionHeading>
        <Button
          className="btn-outline"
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
        </Button>
      </div>
      <p>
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
            ? "Loads OpenStreetMap, a third-party service, only on request."
            : "শুধু আপনার অনুরোধে বাইরের সেবা OpenStreetMap লোড হবে।"}
        </p>
      )}
      <div className="city-map-links">
        <a href={fullMap} target="_blank" rel="noopener noreferrer">
          {en ? "Open full map" : "সম্পূর্ণ মানচিত্র দেখুন"}
        </a>
      </div>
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
    </Surface>
  );
}
