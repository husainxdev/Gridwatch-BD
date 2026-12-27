export const guestPlaceKey = "gw_guest_neighborhood";
export function areaRoute(path: string, id?: string, place?: string) {
  const url = new URL(path, "https://gridwatch.invalid");
  if (id && /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(id))
    url.searchParams.set("location_id", id);
  else if (place) url.searchParams.set("neighborhood", place);
  return url.pathname + url.search;
}
