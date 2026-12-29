export async function GET() {
  if (process.env.GRIDWATCH_TEST_BUILD === "1") {
    const hour = 3600000;
    const start = Math.floor(Date.now() / hour) * hour;
    return Response.json(
      Array.from({ length: 48 }, (_, i) => ({
        time: start + i * hour,
        rain: [10, 20, 40, 75, 35, 10][i % 6],
        storm: i % 6 === 3,
      })),
    );
  }
  try {
    const response = await fetch(
      "https://api.open-meteo.com/v1/forecast?latitude=24.8949&longitude=91.8687&hourly=precipitation_probability,weather_code&timezone=Asia%2FDhaka&forecast_days=2",
      { next: { revalidate: 900 }, signal: AbortSignal.timeout(8000) },
    );
    if (!response.ok) throw Error();
    const { hourly: h } = await response.json();
    if (!Array.isArray(h.time) || h.time.length < 24) throw Error();
    return Response.json(
      h.time.map((time: string, i: number) => {
        const rain = h.precipitation_probability[i],
          code = h.weather_code[i];
        return {
          time: Date.parse(time + "+06:00"),
          rain: Number.isFinite(rain) && rain >= 0 && rain <= 100 ? rain : null,
          storm: Number.isInteger(code) ? [95, 96, 99].includes(code) : null,
        };
      }),
    );
  } catch {
    return Response.json([], { status: 503 });
  }
}
