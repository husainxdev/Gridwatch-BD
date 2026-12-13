import { expect, test } from "@playwright/test";

for (const action of ["refresh", "logout"]) {
  test(
    action + " keeps origin and CSRF checks through Next.js",
    async ({ request, baseURL }) => {
      const path = "/api/auth/" + action;
      const origin = new URL(baseURL!).origin;
      for (const allowed of [true, false]) {
        const headers = {
          Origin: allowed ? origin : "https://untrusted.invalid",
        };
        const preflight = await request.fetch(path, {
          method: "OPTIONS",
          headers: {
            ...headers,
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "content-type,x-csrf-token",
          },
        });
        expect(preflight.status()).toBe(allowed ? 200 : 400);
        expect(preflight.headers()["access-control-allow-origin"]).toBe(
          allowed ? origin : undefined,
        );
        const result = await request.post(path, { headers });
        expect(result.status()).toBe(403);
        expect((await result.json()).detail).toBe(
          allowed ? "CSRF token required" : "Untrusted origin",
        );
      }
      const missing = await request.post(path);
      expect(missing.status()).toBe(403);
      expect((await missing.json()).detail).toBe("Untrusted origin");
      const noSession = await request.post(path, {
        headers: {
          Origin: origin,
          "X-CSRF-Token": "test-only",
          Cookie: "gridwatch_csrf=test-only",
        },
      });
      expect(noSession.status()).toBe(action === "refresh" ? 401 : 204);
      if (action === "logout") {
        const cookies = noSession
          .headersArray()
          .filter((h) => h.name.toLowerCase() === "set-cookie")
          .map((h) => h.value);
        expect(cookies).toHaveLength(2);
        for (const name of ["gridwatch_csrf", "gridwatch_refresh"])
          expect(
            cookies.some(
              (c) => c.startsWith(name + "=") && c.includes("Max-Age=0"),
            ),
          ).toBeTruthy();
      }
    },
  );
}
