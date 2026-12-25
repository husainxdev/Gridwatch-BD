"use client";

import { useEffect, useState } from "react";
import { SylhetOfficeArchive } from "../../src/SylhetOfficeArchive";
import { SylhetOfficialContacts } from "../../src/components/SylhetOfficialContacts";
import { useSearchParams } from "../../src/navigation";
import { NoticeBoard } from "../../src/pages";
import { useLabels } from "../../src/verdict/Controls";
import styles from "./notices.module.css";

export default function Page() {
  const { l } = useLabels();
  const [params] = useSearchParams();
  const hasContactQuery = Boolean(params.get("contact"));
  const [openContacts, setOpenContacts] = useState(hasContactQuery);

  useEffect(() => {
    if (
      hasContactQuery ||
      (typeof window !== "undefined" &&
        window.location.hash === "#sylhet-contacts")
    ) {
      setOpenContacts(true);
    }
  }, [hasContactQuery]);

  return (
    <div className={styles.page}>
      <NoticeBoard />
      <div className={styles.reference}>
        <SylhetOfficeArchive />
        <details
          className={styles.support}
          open={openContacts}
          onToggle={(event) => setOpenContacts(event.currentTarget.open)}
        >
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
