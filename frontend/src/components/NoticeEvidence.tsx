import { useTranslations } from "../language";
import { shortTime } from "../client";
import type { Notice, NoticeSourceStatus } from "../evidence-types";
import {
  LuBookOpen,
  LuCircleAlert,
  LuCircleCheck,
  LuClock,
  LuInfo,
} from "../icons";
import { Badge, ExternalLinkIcon } from "./ui";

const statusText = {
  unchecked: [
    LuInfo,
    "উৎস যাচাইয়ের তথ্য নেই",
    "এই এলাকার উৎস সর্বশেষ কবে খোঁজা হয়েছে, তার রেকর্ড নেই।",
  ],
  no_notices: [
    LuBookOpen,
    "নোটিশ নেই",
    "খোঁজা উৎসের জন্য কোনো কার্যকর যাচাইকৃত নোটিশ পাওয়া যায়নি।",
  ],
  stale: [LuClock, "তথ্য পুরোনো", "উৎসের আগের তথ্য দেখানো হচ্ছে।"],
  fetch_failed: [
    LuCircleAlert,
    "নোটিশ আনা যায়নি",
    "নোটিশ আনা যায়নি। ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।",
  ],
  verified_notice: [
    LuCircleCheck,
    "যাচাইকৃত নোটিশ আছে",
    "মূল উৎস ও ঘোষণার সময় নোটিশে দেখুন।",
  ],
} as const;

export function SourceCheckTime({ value }: { value?: string | null }) {
  const t = useTranslations();
  if (!value || !Number.isFinite(Date.parse(value))) {
    return <>{t("রেকর্ড নেই")}</>;
  }
  return <time dateTime={value}>{shortTime(value)}</time>;
}

export function NoticeSourcePanel({
  source,
  failed = false,
  empty = false,
  compact = false,
  errorMessage,
  onRetry,
  retrying,
}: {
  source?: NoticeSourceStatus;
  failed?: boolean;
  empty?: boolean;
  compact?: boolean;
  errorMessage?: string;
  onRetry?: () => void;
  retrying?: boolean;
}) {
  const t = useTranslations();
  const state = failed ? "fetch_failed" : (source?.state ?? "unchecked");
  const [Icon, title, description] = statusText[state];
  const hasCheck = Boolean(
    source?.checked_at || source?.last_successful_check_at,
  );
  if (compact && state === "unchecked" && !hasCheck) {
    return (
      <p className="civic-notice-unchecked" role="status">
        <LuInfo aria-hidden="true" />
        <span>{t("এখনো কোনো উৎস থেকে নোটিশের তথ্য আনা হয়নি।")}</span>
      </p>
    );
  }
  return (
    <div className={`notice-source-state notice-source-${state}`} role="status">
      <Icon aria-hidden="true" />
      <div>
        <strong>{t(title)}</strong>
        {(!empty || failed) && (
          <p>
            {failed &&
            errorMessage &&
            !errorMessage.includes("অফলাইনে এই তথ্য") &&
            !errorMessage.includes("সম্পন্ন করা যায়নি")
              ? t(errorMessage)
              : t(description)}
          </p>
        )}
        {source?.checked_at && (
          <p>
            {t("সর্বশেষ খোঁজা হয়েছে: ")}
            <SourceCheckTime value={source?.checked_at} />
          </p>
        )}
        {source?.last_successful_check_at &&
          source.last_successful_check_at !== source.checked_at && (
            <p>
              {t("সর্বশেষ সফল খোঁজ:")}{" "}
              <SourceCheckTime value={source?.last_successful_check_at} />
            </p>
          )}
        {state === "fetch_failed" && source?.last_successful_check_at && (
          <p>{t("উৎসের আগের তথ্য দেখানো হচ্ছে।")}</p>
        )}
        {(state === "fetch_failed" || (!compact && empty)) && onRetry && (
          <button
            type="button"
            className="btn btn-outline"
            disabled={retrying}
            onClick={onRetry}
          >
            {t("আবার চেষ্টা করুন")}
          </button>
        )}
      </div>
    </div>
  );
}

export function NoticeProvenance({
  notice,
  linkLabel = "মূল উৎস",
}: {
  notice: Notice;
  linkLabel?: string;
}) {
  const t = useTranslations();
  return (
    <div className="notice-provenance">
      <div className="inline-actions">
        {notice.is_demo ? (
          <Badge>{t("নমুনা")}</Badge>
        ) : notice.verified ? (
          <Badge>
            <LuCircleCheck aria-hidden="true" />
            {t(" উৎস যাচাই করা হয়েছে")}
          </Badge>
        ) : (
          <Badge>{t("যাচাই বাকি")}</Badge>
        )}
        {notice.status === "expired" && <Badge>{t("মেয়াদ শেষ")}</Badge>}
        {notice.is_stale && notice.status !== "expired" && (
          <Badge>{t("তথ্য পুরোনো")}</Badge>
        )}
      </div>
      <p>
        {t("উৎস: ")}
        {notice.source_name || t("উৎস উল্লেখ নেই")}
      </p>
      {notice.source_url && (
        <a href={notice.source_url} target="_blank" rel="noopener noreferrer">
          {t(linkLabel)}
          <ExternalLinkIcon />
        </a>
      )}
      <p>
        {t("উৎসে প্রকাশ:")}{" "}
        {notice.published_at_source
          ? shortTime(notice.published_at_source)
          : t("সময় দেওয়া নেই")}
      </p>
      <p>
        {t("উৎস থেকে আনার সময়:")} <SourceCheckTime value={notice.fetched_at} />
      </p>
      <p>
        {t("নোটিশের সর্বশেষ যাচাই:")}{" "}
        <SourceCheckTime value={notice.verified_at} />
      </p>
      <p>
        {t("মেয়াদ:")}{" "}
        {notice.valid_from
          ? shortTime(notice.valid_from)
          : t("শুরু দেওয়া নেই")}
        {" — "}
        {notice.valid_to ? shortTime(notice.valid_to) : t("শেষ দেওয়া নেই")}
      </p>
    </div>
  );
}
