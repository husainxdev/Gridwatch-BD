import { releaseInfo } from "./release";

export const dynamic = "force-static";
export function GET() {
  return Response.json(releaseInfo(), {
    headers: { "Cache-Control": "no-store", Vary: "Accept, RSC" },
  });
}
