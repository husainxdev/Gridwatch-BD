import { getSiteLocale } from "../../site-metadata";
import { releaseInfo } from "../release";
import { Revision } from "./Revision";
import { LuLayers } from "../../../src/icons";

export default async function Page() {
  const bn = (await getSiteLocale()) === "bn";
  const info = releaseInfo();
  return (
    <section
      className="panel ui-surface release-card"
      aria-labelledby="release-title"
    >
      <header>
        <LuLayers aria-hidden />
        <h1 id="release-title">
          {bn ? "সংস্করণের তথ্য" : "Release information"}
        </h1>
      </header>
      <dl>
        <div>
          <dt>{bn ? "সেবা" : "Service"}</dt>
          <dd translate="no">{info.service}</dd>
        </div>
        <div>
          <dt>{bn ? "পরিবেশ" : "Instance"}</dt>
          <dd>
            <span className="release-mode">
              {info.instance_mode === "demo"
                ? bn
                  ? "নমুনা"
                  : "Demo"
                : bn
                  ? "পাইলট"
                  : "Pilot"}
            </span>
          </dd>
        </div>
        <div>
          <dt>{bn ? "সংস্করণ" : "Revision"}</dt>
          <dd>
            <Revision key={info.revision} bn={bn} value={info.revision} />
          </dd>
        </div>
      </dl>
    </section>
  );
}
