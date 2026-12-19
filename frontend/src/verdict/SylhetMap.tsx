import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useEffect, useRef, useState } from "react";
import { neighborhoods, type Neighborhood } from "./neighborhoods";

export type MapStatus = "on" | "off" | "unknown";

// Approximate neighborhood centers from the design reference. These points
// identify map shortcuts, not service boundaries, feeder locations or reports.
const centers = {
  Zindabazar: [24.89489, 91.86873],
  Ambarkhana: [24.90528, 91.87167],
  Upashahar: [24.88849, 91.88859],
  Shibganj: [24.8952, 91.89073],
  "Madina Market": [24.91012, 91.84825],
  Tilagor: [24.89628, 91.90019],
} satisfies Record<Neighborhood["en"], L.LatLngTuple>;

export default function SylhetMap({
  dark,
  en,
  selected,
  statuses,
  onSelect,
}: {
  dark: boolean;
  en: boolean;
  selected?: Neighborhood;
  statuses: Record<Neighborhood["en"], MapStatus>;
  onSelect: (place: Neighborhood) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const markers = useRef(new Map<Neighborhood["en"], L.Marker>());
  const choose = useRef(onSelect);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    choose.current = onSelect;
  }, [onSelect]);

  useEffect(() => {
    const m = L.map(ref.current!, { scrollWheelZoom: false, maxZoom: 16 });
    map.current = m;
    const layer = L.layerGroup().addTo(m);
    const points = markers.current;
    for (const place of neighborhoods) {
      const marker = L.marker(centers[place.en], {
        icon: pinIcon("unknown", false),
      }).addTo(layer);
      marker.on("click", () => choose.current(place));
      marker.on("keydown", (event: L.LeafletKeyboardEvent) => {
        const key = event.originalEvent.key;
        if (key !== "Enter" && key !== " ") return;
        L.DomEvent.stop(event.originalEvent);
        choose.current(place);
      });
      points.set(place.en, marker);
    }
    const bounds = L.latLngBounds(Object.values(centers));
    const fit = () =>
      m.fitBounds(bounds, { padding: [34, 42], maxZoom: 13, animate: false });
    fit();
    const observer = new ResizeObserver(() => {
      m.invalidateSize({ pan: false });
      if (!m.getBounds().contains(bounds)) fit();
    });
    observer.observe(ref.current!);
    return () => {
      observer.disconnect();
      m.remove();
      map.current = null;
      points.clear();
    };
  }, []);

  useEffect(() => {
    for (const place of neighborhoods) {
      const marker = markers.current.get(place.en);
      if (!marker) continue;
      const status = statuses[place.en];
      const active = selected === place;
      const label =
        (en ? place.en : place.bn) + " · " + labels[status][en ? 1 : 0];
      const icon = pinIcon(status, active);
      // Updating the icon in place preserves keyboard focus on the selected marker.
      marker.setIcon(icon).setZIndexOffset(active ? 300 : 0);
      const element = marker.getElement();
      element?.setAttribute("aria-label", label);
      element?.setAttribute("aria-pressed", String(active));
      const tooltip = document.createElement("span");
      tooltip.textContent = label;
      if (marker.getTooltip()) marker.setTooltipContent(tooltip);
      else marker.bindTooltip(tooltip, { direction: "top", offset: [0, -12] });
    }
  }, [en, selected, statuses]);

  useEffect(() => {
    const m = map.current;
    if (!m) return;
    setFailed(false);
    const theme = dark ? "Dark" : "Light";
    const base = L.tileLayer(
      `https://services.arcgisonline.com/arcgis/rest/services/Canvas/World_${theme}_Gray_Base/MapServer/tile/{z}/{y}/{x}`,
      {
        maxZoom: 16,
        attribution: "© Esri, HERE, Garmin, OpenStreetMap contributors",
      },
    );
    const labels = L.tileLayer(
      `https://services.arcgisonline.com/arcgis/rest/services/Canvas/World_${theme}_Gray_Reference/MapServer/tile/{z}/{y}/{x}`,
      { maxZoom: 16 },
    );
    base
      .on("loading", () => setFailed(false))
      .on("tileerror", () => setFailed(true));
    base.addTo(m);
    labels.addTo(m);
    return () => {
      base.off().remove();
      labels.remove();
    };
  }, [dark]);

  const [lat, lng] = centers[selected?.en ?? "Zindabazar"];
  return (
    <div className="map-container-wrap active">
      <div
        id="sylhet-map"
        ref={ref}
        aria-label={
          en ? "Map of Sylhet neighborhoods" : "সিলেটের পাড়ার মানচিত্র"
        }
      />
      <div className="map-footer">
        {selected && (
          <p className="map-selection" aria-live="polite">
            <strong>{en ? selected.en : selected.bn}</strong>
            <span className={"row-pill " + statuses[selected.en]}>
              {labels[statuses[selected.en]][en ? 1 : 0]}
            </span>
          </p>
        )}
        <span>
          {failed
            ? en
              ? "Basemap unavailable · neighborhood pins still work"
              : "বেসম্যাপ লোড হয়নি · এলাকার পিন ব্যবহার করুন"
            : en
              ? "Tap a neighborhood pin to see its status"
              : "এলাকার অবস্থা দেখতে পিনে চাপুন"}
        </span>
        <span className="tabular" dir="ltr">
          {lat.toFixed(4)}°N, {lng.toFixed(4)}°E
        </span>
      </div>
      <p className="map-caveat">
        {en
          ? "Pins show approximate neighborhood centers."
          : "পিনগুলো এলাকার আনুমানিক কেন্দ্র দেখায়।"}
      </p>
    </div>
  );
}

const labels = {
  on: ["বিদ্যুৎ আছে", "Power on"],
  off: ["বিদ্যুৎ নেই", "Power out"],
  unknown: ["নিশ্চিত তথ্য নেই", "Unconfirmed"],
};

function pinIcon(status: MapStatus, selected: boolean) {
  return L.divIcon({
    className: `neighborhood-map-pin pin-${status}${selected ? " pin-selected" : ""}`,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
  });
}
