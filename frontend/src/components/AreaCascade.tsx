import { formatNumber } from "../bangla";
import { usePlaceLabel, useTranslations } from "../language";
import { Button, Field, Select } from "./ui";
import { LuChevronDown } from "../icons";
import type { Location, Page } from "../client";
import { usePolling } from "../polling";

const childPath = (id: string) =>
  `/api/locations/${id}/children?page_size=100&page=1`;

export function AreaCascade({
  chain,
  onChoose,
}: {
  chain: Location[];
  onChoose: (node: Location | null, nextChain: Location[]) => void;
}) {
  const placeLabel = usePlaceLabel();
  const t = useTranslations();
  const division = chain.find((node) => node.kind === "division");
  const district = chain.find((node) => node.kind === "district");
  const city = chain.find((node) => node.kind === "city_corporation");
  const locality =
    chain.find(
      (node) =>
        ["upazila", "ward", "city_corporation"].includes(node.kind) &&
        (!city || node.kind === "ward"),
    ) ?? city;
  const rootOptions = usePolling<Page<Location>>(
    "/api/locations?roots_only=true&page_size=100&page=1",
    "public",
  );
  const districts = usePolling<Page<Location>>(
    division ? childPath(division.id) : null,
    "public",
  );
  const localities = usePolling<Page<Location>>(
    district ? childPath(district.id) : null,
    "public",
  );
  const wards = usePolling<Page<Location>>(
    city ? childPath(city.id) : null,
    "public",
  );
  const lists = [rootOptions, districts, localities, wards];
  const failed = lists.filter((result) => result.error);
  const addSelected = (items: Location[], node?: Location) =>
    node && !items.some((item) => item.id === node.id)
      ? [...items, node]
      : items;
  const divisionList = addSelected(
    (rootOptions.data?.items ?? []).filter((node) => node.kind === "division"),
    division,
  );
  const districtList = addSelected(
    (districts.data?.items ?? []).filter((node) => node.kind === "district"),
    district,
  );
  const localityList = addSelected(
    (localities.data?.items ?? []).filter((node) =>
      ["upazila", "city_corporation", "ward"].includes(node.kind),
    ),
    city ?? locality,
  );
  const wardList = addSelected(
    (wards.data?.items ?? []).filter((node) => node.kind === "ward"),
    city && locality?.kind === "ward" ? locality : undefined,
  );

  function choose(id: string, options: Location[], parents: Location[]) {
    const ward = wardList.find((node) => node.id === id);
    if (ward && city && options.includes(ward)) {
      onChoose(ward, [...parents, city, ward]);
      return;
    }
    const node = options.find((option) => option.id === id);
    onChoose(
      node ?? parents.at(-1) ?? null,
      node ? [...parents, node] : parents,
    );
  }

  return (
    <div className="civic-cascade">
      {[
        {
          label: t("বিভাগ"),
          placeholder: t("বিভাগ নির্বাচন করুন"),
          options: divisionList,
          value: division?.id,
          parents: [],
          disabled: false,
        },
        {
          label: t("জেলা"),
          placeholder: t("জেলা নির্বাচন করুন"),
          options: districtList,
          value: district?.id,
          parents: division ? [division] : [],
          disabled: !division,
        },
        {
          label: t("উপজেলা / ওয়ার্ড"),
          placeholder: t("উপজেলা বা ওয়ার্ড নির্বাচন করুন"),
          options: [...localityList, ...wardList],
          value: locality?.id,
          parents: division && district ? [division, district] : [],
          disabled: !district,
        },
      ].map(({ label, placeholder, options, value, parents, disabled }) => (
        <Field key={label}>
          {label}
          <span className="civic-select">
            <Select
              aria-label={label}
              className="select-bordered"
              value={value ?? ""}
              disabled={disabled || !options.length}
              onChange={(event) => choose(event.target.value, options, parents)}
            >
              <option value="">{placeholder}</option>
              {options.map((node) => (
                <option value={node.id} key={node.id}>
                  {placeLabel(node.name_bn, node.name_en)}
                </option>
              ))}
            </Select>
            <LuChevronDown aria-hidden="true" />
          </span>
        </Field>
      ))}
      {city && !wards.loading && !wards.error && wardList.length > 0 && (
        <section className="ward-options" aria-label={t("ওয়ার্ড বাছুন")}>
          <h3>{t("আপনার ওয়ার্ড বেছে নিন ")} <span>{formatNumber(wards.data?.total ?? wardList.length)}{t("টি ওয়ার্ড")}</span></h3>
          <div className="ward-grid">
            {wardList.map((node) => (
              <Button type="button" className="btn-outline" key={node.id} aria-pressed={locality?.id === node.id}
                onClick={() => choose(node.id, wardList, chain.filter((parent) => parent.kind === "division" || parent.kind === "district"))}>
                {placeLabel(node.name_bn, node.name_en)}
              </Button>
            ))}
          </div>
          <p className="hint">{t("ওয়ার্ডের প্রশাসনিক পরিচয় দেখানো হচ্ছে। এখান থেকে বিদ্যুতের ফিডার বা সরবরাহের অবস্থা অনুমান করা হয় না।")}</p>
        </section>
      )}
      {!rootOptions.loading && !rootOptions.error && !divisionList.length && (
        <p className="location-empty" role="status">{t("এখনো কোনো এলাকা প্রকাশিত হয়নি। যাচাই করে এলাকা যোগ হলে এখানে খুঁজে পাবেন।")}</p>
      )}
      {failed.length > 0 ? (
        <div className="area-picker-inline" role="status">
          <span>
            {t("এলাকার তালিকা আংশিক পাওয়া যাচ্ছে। নাম দিয়ে খুঁজুন।")}
          </span>
          <Button
            type="button"
            className="btn-outline"
            onClick={() =>
              void Promise.all(failed.map((result) => result.refresh()))
            }
          >
            {t("তালিকা আবার লোড করুন")}
          </Button>
        </div>
      ) : lists.some((result) => result.loading) ? (
        <p className="hint" role="status">
          {t("এলাকার তালিকা লোড হচ্ছে…")}
        </p>
      ) : null}
    </div>
  );
}
