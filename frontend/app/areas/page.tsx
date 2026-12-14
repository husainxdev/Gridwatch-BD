import { publicMetadata } from "../site-metadata";
import { AreaDirectory } from "../../src/AreaDirectory";
export default function Page() {
  return <AreaDirectory />;
}

export const generateMetadata = () =>
  publicMetadata(
    "/areas",
    ["এলাকা খুঁজুন", "নাম দিয়ে এলাকা খুঁজুন ও এলাকার তালিকা দেখুন।"],
    ["Area directory", "Search for an area or browse the directory."],
  );
