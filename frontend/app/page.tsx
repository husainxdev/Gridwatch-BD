import type { Metadata } from "next";
import { Overview } from "../src/Overview";

type HomeProps = {
  searchParams: Promise<{ preview?: string | string[] }>;
};

export async function generateMetadata({
  searchParams,
}: HomeProps): Promise<Metadata> {
  const { preview } = await searchParams;
  return {
    alternates: { canonical: "/" },
    ...(preview === "sample" ? { robots: { index: false, follow: true } } : {}),
  };
}

export default async function Page({ searchParams }: HomeProps) {
  const { preview } = await searchParams;
  const samplePreview =
    preview === "sample" ||
    (preview !== "live" && process.env.GRIDWATCH_REFERENCE_PREVIEW === "1");
  return <Overview samplePreview={samplePreview} initialTime={Date.now()} />;
}
