"use client";

import { SylhetOfficeArchive } from "../../src/SylhetOfficeArchive";
import { SylhetOfficialContacts } from "../../src/components/SylhetOfficialContacts";
import { NoticeBoard } from "../../src/pages";
import { useLabels } from "../../src/verdict/Controls";
import styles from "./notices.module.css";

export default function Page() {
  const { l } = useLabels();
  return (
    <div className={styles.page}>
      <NoticeBoard />
      <div className={styles.reference}>
        <SylhetOfficeArchive />
        <details className={styles.support}>
          <summary>
            <span>
              <strong>{l("অভিযোগের যোগাযোগ", "Complaint contacts")}</strong>
              <small>
                {l(
                  "বিদ্যুৎ অফিস ও কল সেন্টারের নম্বর",
                  "Utility office and call centre numbers",
                )}
              </small>
            </span>
          </summary>
          <SylhetOfficialContacts />
        </details>
      </div>
    </div>
  );
}
