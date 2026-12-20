import Link from "next/link";
import { LuArrowUpRight, LuZap } from "react-icons/lu";
import { shareMetadata } from "../site-metadata";
import AudioOverview from "./AudioOverview";
import ResearchSections from "./ResearchSections";
import { sections } from "./research-data";
import styles from "./research.module.css";

const title = "সিলেট গবেষণা ও অডিও ওভারভিউ | GridWatch BD";
const description =
  "সিলেটের বিদ্যুৎ তথ্যের উৎস, বাংলা অডিও, ১৬টি সম্ভাব্য কাজ ও শীর্ষ তিনটি কাজের ইন্টারেক্টিভ প্রিভিউ।";

export const metadata = {
  title,
  description,
  alternates: { canonical: "/research" },
  ...shareMetadata("bn", title, description, "/research"),
};

export default function ResearchPage() {
  return (
    <div className={styles.page} lang="bn">
      <header className={styles.header}>
        <div className={styles.shell}>
          <div className={styles.brandRow}>
            <a href="#audio-overview" className={styles.brand}>
              <span className={styles.brandIcon}>
                <LuZap aria-hidden />
              </span>
              <span>
                <strong>GridWatch BD</strong>
                <small>সিলেট গবেষণা ও অডিও ওভারভিউ</small>
              </span>
            </a>
            <Link href="/" className={styles.homeLink}>
              মূল সাইট <LuArrowUpRight aria-hidden />
            </Link>
          </div>
          <nav className={styles.sectionNav} aria-label="গবেষণার বিভাগ">
            {sections.map(([id, label]) => (
              <a key={id} href={`#${id}`}>
                {label}
              </a>
            ))}
          </nav>
        </div>
      </header>

      <main className={styles.shell}>
        <AudioOverview />
        <ResearchSections />
      </main>

      <footer className={styles.footer}>
        <div className={styles.shell}>
          <div>
            <strong>GridWatch BD · সিলেট গবেষণা</strong>
            <p>
              প্রদত্ত প্রতিবেদনের তথ্যসীমা ২০ ডিসেম্বর ২০২৬। প্রকাশিত প্রমাণ
              থেকে বর্তমান অবস্থা আলাদাভাবে যাচাই করুন।
            </p>
          </div>
          <a href="#audio-overview">ওপরে যান</a>
        </div>
      </footer>
    </div>
  );
}
