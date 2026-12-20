import { expect, test } from "@playwright/test";

test("disposable release proof rejects an incorrect page title", async ({
  page,
}) => {
  await page.goto("/");
  expect(await page.title()).toBe("INTENTIONAL RELEASE GATE FAILURE");
});
