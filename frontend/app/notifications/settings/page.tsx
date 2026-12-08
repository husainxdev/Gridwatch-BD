"use client";

import { NotificationSettingsPage } from "../../../src/Notifications";
import { RequireUser } from "../../../src/pages";

export default function Page() {
  return (
    <RequireUser>
      <NotificationSettingsPage />
    </RequireUser>
  );
}
