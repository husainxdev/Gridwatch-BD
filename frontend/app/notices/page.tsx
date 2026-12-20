"use client";

import { SylhetOfficeArchive } from "../../src/SylhetOfficeArchive";
import { SylhetOfficialContacts } from "../../src/components/SylhetOfficialContacts";
import { NoticeBoard } from "../../src/pages";
import styles from "./notices.module.css";

export default function Page() {
  return (
    <div className={styles.page}>
      <NoticeBoard />
      <div className={styles.reference}>
        <SylhetOfficeArchive />
        <SylhetOfficialContacts />
      </div>
    </div>
  );
}
