import { expect, type Page } from "@playwright/test";

export async function expectNoStoredSession(page: Page) {
  const storage = await page.evaluate(() => ({
    local: Object.keys(localStorage).filter(
      (key) =>
        !/^gridwatch-(font-size|low-data|pause-heading|language|numerals(?:-bn|-en)?|selected-area|report-browser|recent-areas:(?:guest|[a-f0-9-]{36}))$/.test(
          key,
        ),
    ),
    session: Object.keys(sessionStorage),
  }));
  expect(storage).toEqual({ local: [], session: [] });
}
