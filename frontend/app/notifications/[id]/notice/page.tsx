import { NotificationNoticePage } from "../../../../src/Notifications";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return <NotificationNoticePage id={(await params).id} />;
}
