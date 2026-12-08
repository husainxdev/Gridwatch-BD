"use client";

import { useTranslations } from "../src/language";
import { PageHeading, Button } from "../src/components/ui";
export default function ErrorPage({ reset }: { reset: () => void }) {
  const t = useTranslations();
  return (
    <section role="alert" className="card">
      <PageHeading>{t("পাতাটি খোলা যায়নি")}</PageHeading>
      <p>{t("আবার চেষ্টা করুন।")}</p>
      <Button onClick={reset}>{t("আবার চেষ্টা করুন")}</Button>
    </section>
  );
}
