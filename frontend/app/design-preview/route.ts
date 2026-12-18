import { readFileSync } from "node:fs";
import { join } from "node:path";

// Standalone design specimen. No user data, authentication or reporting API.
export const dynamic = "force-static";

const asset = (file: string) => readFileSync(join(process.cwd(), file));
const text = (file: string) => asset(file).toString("utf8");
function previewFonts() {
  let css = "";
  for (const family of ["hind-siliguri", "inter"]) {
    const root = "node_modules/@fontsource/" + family + "/";
    for (const weight of [400, 500, 600, 700]) {
      for (const subset of family === "inter"
        ? ["latin"]
        : ["bengali", "latin"]) {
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
        asset("node_modules/" + file).toString("base64") +
        '"></script>',
    )
    .join("");
  const styles =
    "<style>" +
    previewFonts() +
    text("node_modules/leaflet/dist/leaflet.css") +
    "/*" +
    text("node_modules/leaflet/LICENSE") +
    "*/</style>";
  const html = text("design-reference.html")
    .replace(
      /<link rel="preconnect"[\s\S]*?<style>/,
      () => styles + libraries + "<style>",
    )
    .replace(
      "<title>",
      '<meta name="robots" content="noindex,nofollow"><title>নমুনা · ',
    )
    .replace(
      '<span class="city-pill"',
      '<a class="city-pill" style="text-decoration:none" href="/" aria-label="মূল সাইটে ফিরুন"',
    )
    .replace('id="city-pill">সিলেট</span>', 'id="city-pill">সিলেট · নমুনা</a>')
    .replace(
      "isBn ? 'সিলেট' : 'Sylhet'",
      "isBn ? 'সিলেট · নমুনা' : 'Sylhet · Demo'",
    )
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
    )
    .replace(
      "</body>",
      `<script>
 document.fonts.ready.then(()=>{
 if(innerWidth>860){
 const pills=document.querySelector('.area-pills');
 scrollTo(0,pills.getBoundingClientRect().top+scrollY-document.querySelector('.topbar').offsetHeight);
 document.querySelectorAll('.hour-hit')[23].dispatchEvent(new MouseEvent('mouseenter'));
 }
 })
 </script></body>`,
    );
  return new Response(html, {
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}
