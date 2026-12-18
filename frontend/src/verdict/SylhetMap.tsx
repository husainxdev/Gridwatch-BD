import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useEffect, useRef, useState } from "react";
export default function SylhetMap({
  dark,
  en,
}: {
  dark: boolean;
  en: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const m = L.map(ref.current!).setView([24.8949, 91.8687], 13);
    map.current = m;
    const observer = new ResizeObserver(() => m.invalidateSize());
    observer.observe(ref.current!);
    return () => {
      observer.disconnect();
      m.remove();
      map.current = null;
    };
  }, []);
  useEffect(() => {
    const layers = ["Base", "Reference"].map((layer) =>
      L.tileLayer(
        "https://services.arcgisonline.com/arcgis/rest/services/Canvas/World_" +
          (dark ? "Dark" : "Light") +
          "_Gray_" +
          layer +
          "/MapServer/tile/{z}/{y}/{x}",
        {
          maxZoom: 16,
          attribution: "Tiles © Esri, HERE, Garmin, OpenStreetMap contributors",
        },
      )
        .on("tileerror", () => setFailed(true))
        .on("tileload", () => setFailed(false))
        .addTo(map.current!),
    );
    return () => {
      layers.forEach((l) => l.remove());
    };
  }, [dark]);
  return (
    <div className="map-container-wrap active">
      <div id="sylhet-map" ref={ref} />
      <div className="map-footer">
        {failed
          ? en
            ? "Map unavailable"
            : "মানচিত্র লোড হয়নি"
          : en
            ? "Sylhet · No verified ward coordinates"
            : "সিলেট · ওয়ার্ডের অবস্থান যাচাই হয়নি"}
        <span className="tabular">24.8949°N, 91.8687°E</span>
      </div>
    </div>
  );
}
