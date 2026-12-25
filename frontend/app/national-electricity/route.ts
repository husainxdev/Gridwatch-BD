import snapshot from "../../src/electricity-snapshot.json";

// Public, annual World Development Indicators only. Never merge with local notices.
export const runtime = "nodejs";
export const dynamic = "force-static";
export const revalidate = 86400;

async function indicator(code: string, max: number) {
  const response = await fetch(
    `https://api.worldbank.org/v2/country/BGD/indicator/${code}?format=json&mrnev=5`,
    { signal: AbortSignal.timeout(5000), redirect: "error" },
  );
  if (!response.ok) throw new Error("Indicator unavailable");
  const [, rows] = await response.json();
  const series = new Map<number, number>();
  for (const row of rows) {
    const year = Number(row.date);
    if (
      row.countryiso3code === "BGD" &&
      row.indicator?.id === code &&
      Number.isInteger(year) &&
      year >= 2000 &&
      year <= new Date().getUTCFullYear() &&
      Number.isFinite(row.value) &&
      row.value >= 0 &&
      row.value <= max
    ) {
      series.set(year, row.value);
    }
  }
  return series;
}

export async function GET() {
  if (process.env.GRIDWATCH_TEST_BUILD === "1")
    return Response.json(snapshot, { headers: { Vary: "Accept, RSC" } });
  try {
    const [access, usage] = await Promise.all([
      indicator("EG.ELC.ACCS.ZS", 100),
      indicator("EG.USE.ELEC.KH.PC", Number.MAX_SAFE_INTEGER),
    ]);
    const series = Array.from(access, ([year, value]) => ({
      year,
      access: value,
      kwh: usage.get(year),
    }))
      .filter((row) => row.kwh !== undefined)
      .sort((a, b) => b.year - a.year);
    if (series.length && series[0].year >= snapshot[0].year)
      return Response.json(series, { headers: { Vary: "Accept, RSC" } });
  } catch {
    console.warn(
      "World Bank data unavailable, using dated Bangladesh snapshot",
    );
  }
  return Response.json(snapshot, { headers: { Vary: "Accept, RSC" } });
}
