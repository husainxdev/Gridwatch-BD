import { expect, test } from "@playwright/test";

test("a verified area lists feeder evidence only when it has been reviewed", async ({
  page,
}) => {
  await page.goto("/areas?search=Sylhet");
  const details = page.getByText("ফিডারের তথ্য", { exact: true }).first();
  await details.click();
  await expect(page.getByText(/ফিডার যাচাই বাকি/).first()).toBeVisible();
});

test("the reports service stores a fluctuation and the notices page shows the selected area's schedule state", async ({
  page,
  request,
}) => {
  const locations = await request.get(
    "/api/locations?search=Isolated%20schedule%20fixture",
  );
  expect(locations.ok()).toBeTruthy();
  const area = (await locations.json()).items.find(
    (item: { name_en: string }) =>
      item.name_en === "Schedule isolation fixture",
  );
  expect(area).toBeDefined();
  await page.goto(`/services?section=reports&location_id=${area.id}`);
  const receipt = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/reports/guest") &&
      response.request().method() === "POST",
  );
  await page
    .getByRole("button", { name: "বারবার যাচ্ছে-আসছে", exact: true })
    .click();
  const submitted = await receipt;
  expect(submitted.status()).toBe(201);
  expect((await submitted.json()).kind).toBe("fluctuating");
  await expect(page.locator(".report-feedback")).toContainText(
    "বারবার যাচ্ছে-আসছে",
  );

  await page.goto(`/notices?location_id=${area.id}`);
  await expect(
    page.getByRole("heading", { name: "পরবর্তী ঘোষিত সময়সূচি" }),
  ).toBeVisible();
  await expect(
    page.getByText("এই এলাকার পরবর্তী যাচাইকৃত ঘোষণা পাওয়া যায়নি।"),
  ).toBeVisible();
});
