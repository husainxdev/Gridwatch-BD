// fetch resolves when headers arrive. Keep cancellation active through body reads.
export class RequestTimeout extends Error {}

export async function requestJson(
  path: string,
  options: RequestInit,
  timeoutMs = 20000,
) {
  const caller = options.signal;
  const controller = new AbortController();
  const cancel = () => controller.abort();
  caller?.throwIfAborted();
  caller?.addEventListener("abort", cancel, { once: true });
  let expired = false;
  const timer = setTimeout(() => {
    expired = true;
    cancel();
  }, timeoutMs);
  try {
    const response = await fetch(path, {
      ...options,
      signal: controller.signal,
    });
    let data: unknown;
    if (response.status !== 204) {
      try {
        data = await response.json();
      } catch (error) {
        // Reverse proxies sometimes send a non-JSON error page. Keep the HTTP status.
        if (response.ok || controller.signal.aborted) throw error;
      }
    }
    controller.signal.throwIfAborted();
    return { response, data };
  } catch (error) {
    caller?.throwIfAborted();
    if (expired) throw new RequestTimeout();
    throw error;
  } finally {
    clearTimeout(timer);
    caller?.removeEventListener("abort", cancel);
  }
}

export async function nearbyEvidence(
  signal: AbortSignal,
  params?: URLSearchParams,
) {
  const { response, data } = await requestJson(
    "/nearby-evidence" + (params ? "?" + params : ""),
    { signal },
  );
  if (!response.ok) throw new Error("Area evidence unavailable");
  return data;
}
