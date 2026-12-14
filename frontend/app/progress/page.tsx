import { publicMetadata } from "../site-metadata";
import { Help as Roadmap } from "../../src/SitePages";
export default function Page() {
  return <Roadmap />;
}

export const generateMetadata = () =>
  publicMetadata(
    "/help",
    [
      "ব্যবহার নির্দেশনা",
      "এলাকা বাছাই, নোটিশ দেখা ও বিদ্যুতের খবর জানানোর নিয়ম জানুন।",
    ],
    ["Help", "Learn to select an area, read notices and report power changes."],
  );
