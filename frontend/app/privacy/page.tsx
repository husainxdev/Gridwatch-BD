import { publicMetadata } from "../site-metadata";
import { Privacy } from "../../src/SitePages";
export default function Page() {
  return <Privacy />;
}

export const generateMetadata = () =>
  publicMetadata(
    "/privacy",
    [
      "গোপনীয়তা",
      "আপনার অ্যাকাউন্ট ও রিপোর্টের তথ্য কীভাবে ব্যবহার করা হয় জানুন।",
    ],
    ["Privacy", "Learn how account and report data are used."],
  );
