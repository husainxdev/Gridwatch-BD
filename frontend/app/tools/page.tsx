import { publicMetadata } from "../site-metadata";

import { AreaTools } from "../../src/AreaTools";

export default function Page() {
  return <AreaTools />;
}

export const generateMetadata = () =>
  publicMetadata(
    "/tools",
    [
      "বিদ্যুতের হিসাব",
      "ব্যাটারি কতক্ষণ চলতে পারে হিসাব করুন ও এলাকার আগের তথ্য দেখুন।",
    ],
    [
      "Electricity tools",
      "Estimate battery runtime and review recorded interruptions.",
    ],
  );
