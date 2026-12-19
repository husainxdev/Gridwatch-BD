import { ServiceDirectory } from "../../src/ServiceDirectory";
import { publicMetadata } from "../site-metadata";
export default function Page() {
  return <ServiceDirectory />;
}
export const generateMetadata = () =>
  publicMetadata(
    "/services",
    ["সব সেবা", "এলাকা খুঁজুন, বিস্তারিত রিপোর্ট, নোটিশ ও মানচিত্র দেখুন।"],
    [
      "All services",
      "Find an area, check community reports, notices and the regional map.",
    ],
  );
