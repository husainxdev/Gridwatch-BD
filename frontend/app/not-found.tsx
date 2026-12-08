"use client";

import { useTranslations } from "../src/language";
import { PageHeading } from "../src/components/ui";
import Link from "next/link";
export default function NotFound() {
  const t = useTranslations();
  return (
    <section className="card">
      <PageHeading>{t("পাতাটি পাওয়া যায়নি")}</PageHeading>
      <Link href="/" className="btn">
        {t("মূল পাতায় ফিরুন")}
      </Link>
    </section>
  );
}
