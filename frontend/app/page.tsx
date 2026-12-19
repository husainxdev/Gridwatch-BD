export const metadata = { alternates: { canonical: "/" } };
import { Overview } from "../src/Overview";
export default function Page() {
  return (
    <Overview
      samplePreview={process.env.GRIDWATCH_REFERENCE_PREVIEW === "1"}
      initialTime={Date.now()}
    />
  );
}
