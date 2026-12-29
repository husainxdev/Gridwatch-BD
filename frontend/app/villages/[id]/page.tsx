import { notFound } from "next/navigation";
import villageIndex from "../../nearby-evidence/sylhet-village-index.json";
import { VillageDetail } from "../../../src/verdict/VillageDetail";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: segment } = await params;
  const id = segment.replace(/%3a/i, ":");
  const village = villageIndex.list.find((row) => row[0] === id);
  if (!village) notFound();
  const [, name, upazila, union, pdfPage] = village;
  if (typeof name !== "string") notFound();
  return (
    <VillageDetail
      name={name}
      upazila={typeof upazila === "string" ? upazila : null}
      union={typeof union === "string" ? union : null}
      source={villageIndex.source}
      page={
        typeof pdfPage === "number" &&
        Number.isSafeInteger(pdfPage) &&
        pdfPage > 0
          ? pdfPage
          : null
      }
    />
  );
}
