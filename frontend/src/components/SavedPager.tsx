import { useTranslations } from "../language";
import { formatNumber } from "../bangla";
import { Button } from "./ui";
import { useEffect } from "react";
export function SavedPager({
  page,
  total,
  loading,
  onChange,
}: {
  page: number;
  total: number;
  loading: boolean;
  onChange: (page: number) => void;
}) {
  const t = useTranslations();
  useEffect(() => {
    if (!loading && total >= 0 && page > Math.max(1, Math.ceil(total / 100)))
      onChange(Math.max(1, Math.ceil(total / 100)));
  }, [page, total, loading, onChange]);
  if (total <= 100) return null;
  return (
    <nav aria-label={t("সংরক্ষিত এলাকার পৃষ্ঠা")} className="inline-actions">
      <Button
        type="button"
        className="btn-sm"
        disabled={page <= 1 || loading}
        onClick={() => onChange(page - 1)}
      >
        {t("আগের সংরক্ষিত তালিকা")}
      </Button>
      <span>
        {t("পৃষ্ঠা ")}
        {formatNumber(page)} / {formatNumber(Math.ceil(total / 100))}
      </span>
      <Button
        type="button"
        className="btn-sm"
        disabled={page * 100 >= total || loading}
        onClick={() => onChange(page + 1)}
      >
        {t("আরও সংরক্ষিত এলাকা")}
      </Button>
    </nav>
  );
}
