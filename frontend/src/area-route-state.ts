export const guestPlaceKey = "gw_guest_neighborhood";
export function areaRoute(path: string, id?: string, place?: string) {
  const url = new URL(path, "https://gridwatch.invalid");
  url.searchParams.delete("location_id");
  url.searchParams.delete("neighborhood");
  if (id && /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(id))
    url.searchParams.set("location_id", id);
  else if (place) url.searchParams.set("neighborhood", place);
  return url.pathname + url.search + url.hash;
}

// All public navigation surfaces must use the same selection. A guest place
// in the URL supersedes any older saved preference.
export function areaLinks(id?: string, guest?: string | null) {
  const link = (path: string) =>
    areaRoute(path, guest ? undefined : id, guest || undefined);
  return {
    home: link("/"),
    notices: link("/notices"),
    services: link("/services"),
    map: link("/services?section=map"),
    reports: link("/services?section=reports"),
    weather: link("/weather"),
  };
}
