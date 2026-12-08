"use client";

import { NotificationsPage } from "../../src/Notifications";
import { RequireUser } from "../../src/pages";

export default function Page() {
  return (
    <RequireUser>
      <NotificationsPage />
    </RequireUser>
  );
}
