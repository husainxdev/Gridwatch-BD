import { readFileSync } from "node:fs";
import { join } from "node:path";

// Standalone design specimen. No user data, authentication or reporting API.
export const dynamic = "force-static";

const asset = (file: string) =>
  readFileSync(join(process.cwd(), "node_modules", file));
const text = (file: string) => asset(file).toString("utf8");
function previewFonts() {
  let css = "";
  for (const family of ["anek-bangla", "hind-siliguri", "inter"]) {
    const root = "@fontsource/" + family + "/";
    const weights = family === "anek-bangla" ? [800] : [400, 500, 600, 700];
    const subsets =
      family === "inter"
        ? ["latin"]
        : family === "anek-bangla"
          ? ["bengali"]
          : ["bengali", "latin"];
    for (const weight of weights) {
      for (const subset of subsets) {
        css += text(root + subset + "-" + weight + ".css").replace(
          /url\(\.\/(.*?woff2)\).*?;/g,
          (_, path: string) =>
            "url(data:font/woff2;base64," +
            asset(root + path).toString("base64") +
            ") format('woff2');",
        );
      }
    }
    css += "/*" + text(root + "LICENSE").replaceAll("*/", "") + "*/";
  }
  return css;
}
export function GET() {
  const libraries = ["leaflet/dist/leaflet.js", "lucide/dist/umd/lucide.min.js"]
    .map(
      (file) =>
        '<script src="data:text/javascript;base64,' +
        asset(file).toString("base64") +
        '"></script>',
    )
    .join("");
  const styles =
    "<style>" +
    previewFonts() +
    text("leaflet/dist/leaflet.css") +
    "/*" +
    text("leaflet/LICENSE") +
    "*/</style>";
  const sharedCSS = [
    "design-tokens.css",
    "layout.css",
    "styles.css",
    "final-theme.css",
  ]
    .map((file) => readFileSync(join(process.cwd(), "src", file), "utf8"))
    .join("\n")
    .replace(/^@(import|source) .*;$/gm, "");
  const html = readFileSync(
    join(process.cwd(), "design-reference.html"),
    "utf8",
  )
    .replace(
      /<link rel="preconnect"[\s\S]*?(?=<\/head>)/,
      () => styles + libraries + "<style>" + sharedCSS + "</style>",
    )
    .replace(
      "<title>",
      '<meta name="robots" content="noindex,nofollow"><title>নমুনা · ',
    )
    .replace(
      '<span class="city-pill"',
      '<a class="city-pill" style="text-decoration:none" href="/" aria-label="মূল সাইটে ফিরুন"',
    )
    .replace('id="city-pill">সিলেট</span>', 'id="city-pill">নমুনা</a>')
    .replace("isBn ? 'সিলেট' : 'Sylhet'", "isBn ? 'নমুনা' : 'Demo'")
    .replaceAll("লাইভ ·", "নমুনা ·")
    .replaceAll("Live ·", "Demo ·")
    .replaceAll("GridWatch BD (", "[নমুনা / Demo] GridWatch BD (")
    .replace("তথ্য হালনাগাদ হয়েছে — এইমাত্র", "নমুনা তথ্য দেখছেন")
    .replace(
      "তথ্য সূত্র: বিপিডিবি সিলেট ঘোষিত শিডিউল, Open-Meteo আবহাওয়া ও স্থানীয় বাসিন্দাদের যাচাইকৃত রিপোর্ট",
      "এটি ডিজাইনের নমুনা। এখানে দেখানো ভোট, অবস্থান, আবহাওয়া ও নোটিশ বাস্তব নয়।",
    )
    .replace(
      "Sources: BPDB Sylhet schedules, Open-Meteo weather & local resident reports",
      "Design preview only. All votes, locations, weather and notices are examples.",
    );
  return new Response(html, {
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}
