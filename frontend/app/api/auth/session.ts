// Only these two bodyless endpoints use cookie sessions. Preserve the browser
// origin verbatim so FastAPI can enforce its origin and double-submit checks.
export function sessionHandler(action: "refresh" | "logout") {
  return async function handle(request: Request) {
    const target = process.env.GRIDWATCH_API_TARGET || "http://127.0.0.1:8000";
    const preflight = request.method === "OPTIONS";
    const incoming = new Headers();
    const allowed = preflight
      ? [
          "origin",
          "access-control-request-method",
          "access-control-request-headers",
        ]
      : ["origin", "authorization", "x-csrf-token"];
    for (const key of allowed) {
      const value = request.headers.get(key);
      if (value) incoming.set(key, value);
    }
    if (!preflight) {
      const cookies = request.headers
        .get("cookie")
        ?.split(";")
        .map((c) => c.trim())
        .filter((c) => /^gridwatch_(refresh|csrf)=/.test(c))
        .join("; ");
      if (cookies) incoming.set("cookie", cookies);
    }
    const headers = new Headers({
      "Cache-Control": "private, no-store",
      Vary: "Origin, Access-Control-Request-Method, Access-Control-Request-Headers",
    });
    try {
      const upstream = await fetch(new URL("/api/auth/" + action, target), {
        method: request.method,
        headers: incoming,
        cache: "no-store",
        redirect: "error",
      });
      for (const key of [
        "content-type",
        "access-control-allow-origin",
        "access-control-allow-credentials",
        "access-control-allow-methods",
        "access-control-allow-headers",
        "access-control-max-age",
        "retry-after",
        "www-authenticate",
      ]) {
        const value = upstream.headers.get(key);
        if (value) headers.set(key, value);
      }
      if (!preflight)
        for (const cookie of upstream.headers.getSetCookie())
          headers.append("set-cookie", cookie);
      return new Response(upstream.body, { status: upstream.status, headers });
    } catch {
      return Response.json(
        { detail: "সার্ভারের সঙ্গে যোগাযোগ করা যাচ্ছে না। আবার চেষ্টা করুন।" },
        { status: 502, headers },
      );
    }
  };
}
