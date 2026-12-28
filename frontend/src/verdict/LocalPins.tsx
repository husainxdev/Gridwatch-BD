import { useEffect, useState } from "react";
import { api, type Location } from "../client";
import { useLabels } from "./Controls";
import { movePin } from "./pins";
import { neighborhoods } from "./neighborhoods";

export function LocalPins({
  ids,
  save,
  choose,
  places = false,
}: {
  ids: string[];
  save: (next: string[]) => void;
  choose: (id: string) => void;
  places?: boolean;
}) {
  const { l, name, num } = useLabels();
  const [open, setOpen] = useState(false);
  const [labels, setLabels] = useState<Record<string, Location>>({});
  useEffect(() => {
    if (!open || places) return;
    const controller = new AbortController();
    for (const id of ids)
      api<Location>("/api/locations/" + id, { signal: controller.signal })
        .then((loc) => {
          if (!controller.signal.aborted && loc.id === id)
            setLabels((prev) => ({ ...prev, [id]: loc }));
        })
        .catch(() => {
          /* The identifier remains removable offline. */
        });
    return () => controller.abort();
  }, [open, places, ids]);
  if (!ids.length) return null;
  return (
    <details
      className="local-pins"
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary>
        {places
          ? l("পছন্দের পাড়া", "Favourite neighbourhoods")
          : l("পছন্দের এলাকা", "Favourite areas")}{" "}
        · {num(ids.length)}
      </summary>
      <small>{l("শুধু এই ডিভাইসে", "On this device only")}</small>
      {ids.map((id, i) => {
        const place = neighborhoods.find((p) => "place:" + p.en === id);
        const text = place
          ? l(place.bn, place.en)
          : labels[id]
            ? name(labels[id])
            : l("এলাকা", "Area") + " " + num(i + 1) + " · " + id.slice(0, 6);
        return (
          <div key={id}>
            <button type="button" onClick={() => choose(id)}>
              {text}
            </button>
            <button
              type="button"
              aria-label={l("উপরে", "Move up") + " " + text}
              disabled={!i}
              onClick={() => save(movePin(ids, id, -1))}
            >
              ↑
            </button>
            <button
              type="button"
              aria-label={l("নিচে", "Move down") + " " + text}
              disabled={i === ids.length - 1}
              onClick={() => save(movePin(ids, id, 1))}
            >
              ↓
            </button>
            <button
              type="button"
              aria-label={l("পিন সরান", "Remove pin") + " " + text}
              onClick={() => save(ids.filter((x) => x !== id))}
            >
              ×
            </button>
          </div>
        );
      })}
    </details>
  );
}
