export const metadata = { alternates: { canonical: "/" } };
import { Overview } from "../src/Overview";
export default function Page() {
  return (
    <>
      <link
        rel="preload"
        as="image"
        href="/art/skyline-quiet.svg"
        fetchPriority="high"
      />
      <link
        rel="preload"
        as="image"
        href="/art/lantern-idle.svg"
        fetchPriority="high"
      />
      <Overview />
    </>
  );
}
