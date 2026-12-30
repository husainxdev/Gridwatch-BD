import type { ReactNode } from "react";
import { publicMetadata } from "../../site-metadata";

export const generateMetadata = () =>
  publicMetadata(
    "/national-electricity",
    [
      "জাতীয় বিদ্যুৎ তথ্য",
      "বাংলাদেশের জাতীয় বিদ্যুৎ সংযোগের হার ও মাথাপিছু বিদ্যুৎ ব্যবহারের পরিসংখ্যান দেখুন।",
    ],
    [
      "National electricity indicators",
      "View Bangladesh national electricity access and annual per-capita electricity consumption indicators.",
    ],
  );

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
