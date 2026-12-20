import villageIndex from "./sylhet-village-index.json";
import type { AreaStatus, Location } from "../../src/evidence-types";

const publicOrigin = "https://gridwatchbd.onrender.com";
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const cityId = "48e560bc-d9c2-5907-a86f-62dd970de143";

function upstream() {
  const configured = process.env.GRIDWATCH_API_TARGET;
  if (!configured) return publicOrigin;
  const target = new URL(configured);
  if (
    process.env.NODE_ENV === "development" &&
    ["localhost", "127.0.0.1", "[::1]"].includes(target.hostname)
  )
    return publicOrigin;
  return target.origin;
}

async function source<T>(path: string, seconds: number): Promise<T> {
  const response = await fetch(upstream() + path, {
    next: { revalidate: seconds },
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error("Public area evidence unavailable");
  return response.json() as Promise<T>;
}

async function verifiedWards() {
  const { items } = await source<{ items: Location[] }>(
    "/api/locations?kind=ward&status=verified&page_size=50",
    600,
  );
  return items
    .filter(
      (ward) =>
        ward.kind === "ward" &&
        ward.parent_id === cityId &&
        ward.verification_status === "verified",
    )
    .map(({ id, name_bn, name_en }) => ({ id, name_bn, name_en }));
}

function censusVillages(params: URLSearchParams) {
  const page = Math.max(
    1,
    Math.min(500, Number.parseInt(params.get("page") ?? "1", 10) || 1),
  );
  const canonical = (name: string) =>
    name.normalize("NFKC").trim().toLocaleLowerCase("en");
  const search = canonical((params.get("search") ?? "").slice(0, 80));
  const pageSize = 8;
  const matching = !search
    ? villageIndex.list
    : (() => {
        const prefix = villageIndex.list.filter((row) =>
          canonical(String(row[1])).startsWith(search),
        );
        if (Array.from(search).length === 1) return prefix;
        return [
          ...prefix,
          ...villageIndex.list.filter((row) => {
            const name = canonical(String(row[1]));
            return !name.startsWith(search) && name.includes(search);
          }),
        ];
      })();
  const items = matching
    .slice((page - 1) * pageSize, page * pageSize)
    .map(([id, name, upazila, union, pdfPage]) => ({
      id,
      name_bn: null,
      name_en: name,
      upazila,
      union,
      source_url: villageIndex.source + "#page=" + pdfPage,
    }));
  return {
    items,
    total: matching.length,
    page,
    pageSize,
    catalogTotal: villageIndex.list.length,
  };
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  if (params.get("view") === "villages") {
    try {
      return Response.json(censusVillages(params));
    } catch {
      return Response.json({ error: "unavailable" }, { status: 503 });
    }
  }
  const ids = params.getAll("id");
  if (
    ids.length > 2 ||
    new Set(ids).size !== ids.length ||
    ids.some((id) => !uuid.test(id))
  )
    return Response.json({ error: "invalid_wards" }, { status: 400 });
  try {
    const wards = await verifiedWards();
    if (!ids.length) return Response.json({ wards });
    if (!ids.every((id) => wards.some((ward) => ward.id === id)))
      return Response.json({ error: "unknown_ward" }, { status: 404 });
    const evidence = await Promise.all(
      ids.map(async (id) => {
        try {
          const d = await source<AreaStatus>(
            "/api/area-overview?location_id=" +
              encodeURIComponent(id) +
              "&page=1",
            30,
          );
          if (!d.available || d.area.id !== id || d.instance_mode === "demo")
            return { id, available: false };
          const community = d.community;
          const now = Date.now();
          const last = community.latest_observed_at
            ? Date.parse(community.latest_observed_at)
            : NaN;
          const retrieved = Date.parse(d.retrieved_at);
          const recent =
            Number.isFinite(retrieved) &&
            now - retrieved <= 5 * 60000 &&
            Number.isFinite(last) &&
            now >= last &&
            now - last <= community.window_minutes * 60000;
          const next =
            d.notice_source_status.state === "verified_notice" &&
            d.next_notice &&
            Date.parse(d.next_notice.starts_at) > now &&
            /^https?:\/\//i.test(d.next_notice.source_url)
              ? {
                  start: d.next_notice.starts_at,
                  end: d.next_notice.ends_at,
                  title: d.next_notice.title,
                  url: d.next_notice.source_url,
                }
              : null;
          return {
            id,
            available: true,
            checked: recent ? last : null,
            on: recent ? community.with_power : null,
            off: recent ? community.without_power : null,
            lowConfidence: community.low_confidence,
            next,
          };
        } catch {
          return { id, available: false };
        }
      }),
    );
    return Response.json({ evidence });
  } catch {
    return Response.json({ error: "unavailable" }, { status: 503 });
  }
}
