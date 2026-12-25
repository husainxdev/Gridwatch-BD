// Only city-level coordinates ever leave the server.
export const runtime = "nodejs";
const url =
  "https://api.open-meteo.com/v1/forecast?latitude=24.895&longitude=91.869&current=weather_code&hourly=weather_code&timezone=Asia%2FDhaka&timeformat=unixtime&forecast_days=2";
export const revalidate = 1200;
export async function GET() {
  try {
    const res = await fetch(url, {
      cache: "force-cache",
      next: { revalidate: 1200 },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) throw Error();
    const { current, hourly } = await res.json();
    const at = Number(current.time) * 1000;
    if (!Number.isFinite(at) || Math.abs(Date.now() - at) > 45 * 60000)
      throw Error();
    const hours = hourly.time.map((t: number, i: number) => ({
      time: t * 1000,
      code: hourly.weather_code[i],
    }));
    return Response.json(
      { at, code: current.weather_code, hours },
      { headers: { "Cache-Control": "public, max-age=120, s-maxage=300" } },
    );
  } catch {
    return new Response(null, {
      status: 204,
      headers: { "Cache-Control": "no-store" },
    });
  }
}
