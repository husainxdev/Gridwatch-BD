import { useEffect, useState, useRef } from "react";
import { api, type Location } from "../client";
import { useLabels } from "./Controls";
import { movePin } from "./pins";
import { neighborhoods } from "./neighborhoods";

export function LocalPins({
  ids,
  save,
  choose,
  places = false,
  account = false,
}: {
  ids: string[];
  save: (next: string[]) => boolean;
  choose: (id: string) => void;
  places?: boolean;
  account?: boolean;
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
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState("");
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  async function transfer(upload: boolean) {
    if (busy) return;
    const controller = new AbortController();
    pending.current = controller;
    const { signal } = controller;
    setBusy(true);
    setResult("");
    try {
      if (upload) {
        for (const id of ids) {
          signal.throwIfAborted();
          await api("/api/saved-areas/" + id, { method: "POST", signal });
        }
      } else {
        const incoming = new Set(ids);
        for (let page = 1; ; page++) {
          const data = await api<{
            items: { id: string; available: boolean }[];
            total: number;
            page_size: number;
          }>("/api/saved-areas?page=" + page, { signal });
          signal.throwIfAborted();
          for (const item of data.items)
            if (
              item.available &&
              /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(item.id)
            )
              incoming.add(item.id);
          if (
            !Number.isSafeInteger(data.page_size) ||
            data.page_size < 1 ||
            !Number.isSafeInteger(data.total)
          )
            throw Error();
          if (!data.items.length || page * data.page_size >= data.total) break;
        }
        if (!save([...incoming])) throw Error();
      }
      setResult(l("অঞ্চলগুলো সংরক্ষিত হয়েছে", "Areas saved"));
    } catch {
      setResult(
        l(
          "সব এলাকা সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।",
          "Not all areas were saved. Try again.",
        ),
      );
    } finally {
      setBusy(false);
    }
  }
  if (!ids.length && !account) return null;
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
      {account && (
        <section className="gw-transfer">
          <small>
            {l(
              "শুধু যাচাই করা এলাকা যোগ হবে। আগের তালিকা ও ক্রম মুছবে না।",
              "Add verified areas only. Existing entries are kept. Ordering stays local.",
            )}
          </small>
          <button
            type="button"
            disabled={busy || !ids.length}
            onClick={() => void transfer(true)}
          >
            {l("অ্যাকাউন্টে যোগ করুন", "Copy to account")}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void transfer(false)}
          >
            {l("অ্যাকাউন্ট থেকে আনুন", "Import from account")}
          </button>
          <span role="status">
            {busy ? l("অপেক্ষা করুন…", "Working…") : result}
          </span>
        </section>
      )}
      <fieldset disabled={busy} style={{ border: 0, padding: 0, minWidth: 0 }}>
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
      </fieldset>{" "}
    </details>
  );
}
