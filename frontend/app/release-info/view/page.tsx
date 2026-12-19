import { getSiteLocale } from "../../site-metadata";
import { releaseInfo } from "../release";

export default async function Page() {
  const bn = (await getSiteLocale()) === "bn";
  const info = releaseInfo();
  return (
    <section className="panel ui-surface">
      <h1 className="ui-page-title">
        {bn ? "সংস্করণের তথ্য" : "Release information"}
      </h1>
      <dl>
        <dt>{bn ? "সেবা" : "Service"}</dt>
        <dd>{info.service}</dd>
        <dt>{bn ? "সংস্করণ" : "Revision"}</dt>
        <dd>
          <code>{info.revision}</code>
        </dd>
        <dt>{bn ? "পরিবেশ" : "Instance"}</dt>
        <dd>
          {info.instance_mode === "demo"
            ? bn
              ? "নমুনা"
              : "Demo"
            : bn
              ? "পাইলট"
              : "Pilot"}
        </dd>
      </dl>
    </section>
  );
}
