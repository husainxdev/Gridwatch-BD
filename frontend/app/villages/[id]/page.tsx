import { notFound } from "next/navigation";
import { cache } from "react";
import villageIndex from "../../nearby-evidence/sylhet-village-index.json";
import { publicMetadata } from "../../site-metadata";
import { VillageDetail } from "../../../src/verdict/VillageDetail";

type Props = { params: Promise<{ id: string }> };

const getVillage = cache((segment: string) => {
  const id = segment.replace(/%3a/i, ":");
  const village = villageIndex.list.find((row) => row[0] === id);
  if (!village) notFound();
  const [, name, upazila, union, pdfPage] = village;
  if (typeof name !== "string") notFound();
  return {
    name,
    upazila: typeof upazila === "string" ? upazila : null,
    union: typeof union === "string" ? union : null,
    source: villageIndex.source,
    page:
      typeof pdfPage === "number" &&
      Number.isSafeInteger(pdfPage) &&
      pdfPage > 0
        ? pdfPage
        : null,
  };
});

export async function generateMetadata({ params }: Props) {
  const { id } = await params;
  const { name, upazila, union } = getVillage(id);
  const place = [name, union, upazila].filter(Boolean).join(", ");
  return publicMetadata(
    "/villages/" + encodeURIComponent(id.replace(/%3a/i, ":")),
    [
      name + " · জনশুমারি ২০২২",
      place +
        "। সিলেট জেলার জনশুমারির তথ্য ও মূল উৎস দেখুন। এই গ্রামের লাইভ বিদ্যুৎ তথ্য নেই।",
    ],
    [
      name + " · Census 2022",
      place +
        ". View the Sylhet district census record and original source. No live power data is available for this village.",
    ],
  );
}

export default async function Page({ params }: Props) {
  return <VillageDetail {...getVillage((await params).id)} />;
}
