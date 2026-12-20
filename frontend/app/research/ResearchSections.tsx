"use client";
import { useState } from "react";
import {
  benchmarks,
  bn,
  features,
  offices,
  sources,
  sourceGroups,
  tiers,
  tierKeys,
  type Tier,
} from "./research-data";
import s from "./research.module.css";

const normalize = (text: string) =>
  text
    .normalize("NFC")
    .toLowerCase()
    .replace(/[০-৯]/g, (d) => String("০১২৩৪৫৬৭৮৯".indexOf(d)))
    .replace(/[\s.-]/g, "");
function Audit() {
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("");
  const selected = sources.filter(
    (source) =>
      (!group || source.group === group) &&
      normalize(Object.values(source).join(" ")).includes(normalize(query)),
  );
  return (
    <section id="data-sources">
      <h2>সিলেটের বিদ্যুৎ তথ্যের উৎস ও কভারেজ</h2>
      <p>
        বিদ্যুৎ বিভাগ নীতি ও হটলাইন পরিচালনা করে। পাওয়ার গ্রিড সঞ্চালন দেখভাল
        করে। সিলেটে বিতরণের দায়িত্ব বিউবো এবং পবিস-১ ও ২-এর মধ্যে ভাগ করা। একই
        উপজেলায় একাধিক দপ্তর থাকতে পারে।
      </p>
      <article className={s.card}>
        <h3>গবেষণার তারিখে রেকর্ডের বয়স</h3>
        {(
          [
            ["বিউবো আর্কাইভ", "৩ দিন", 3],
            ["পাওয়ার গ্রিড", "১ দিন", 1],
            ["পবিস-১ ও ২-এর সূচি", "প্রায় ৮ মাস", 240],
          ] as const
        ).map(([name, age, days]) => (
          <div key={name}>
            {name} · {age}
            <progress value={days} max={240} />
          </div>
        ))}
        <p>
          তারিখহীন চাহিদা, ফাঁকা বিভাগীয় বোর্ড ও অনুপস্থিত ডাউনলোডের বয়স হিসাব
          করা যায়নি।
        </p>
      </article>
      <a href="/sources#sylhet-offices">
        দপ্তরের সর্বশেষ সংগৃহীত নোটিশ দেখুন ↗
      </a>
      <input
        type="search"
        aria-label="উৎস খুঁজুন"
        placeholder="উৎস, এলাকা বা দপ্তর খুঁজুন"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <div className={s.filters}>
        {Object.entries({ "": "সব উৎস", ...sourceGroups }).map(
          ([key, label]) => (
            <button
              key={key}
              aria-pressed={group === key}
              onClick={() => setGroup(key)}
            >
              {label}
            </button>
          ),
        )}
      </div>
      <div className={s.grid}>
        {selected.map((source) => (
          <article className={s.card} key={source.url}>
            <small>{source.status}</small>
            <h3>{source.title}</h3>
            <p>{source.coverage}</p>
            <p>{source.updated}</p>
            <details>
              <summary>প্রমাণ ও সীমাবদ্ধতা</summary>
              {source.access} · {source.evidence}
            </details>
            <a href={source.url}>মূল উৎস ↗</a>
          </article>
        ))}
      </div>
      {!selected.length && <p role="status">কোনো উৎস মেলেনি।</p>}
    </section>
  );
}
function Preview() {
  const [tab, setTab] = useState(0);
  const [office, setOffice] = useState(offices[0]);
  const [search, setSearch] = useState("");
  const results = offices.filter((item) =>
    normalize(item.name + item.tags + item.coverage).includes(
      normalize(search),
    ),
  );
  return (
    <section id="top-three">
      <h2>সবার আগে যে তিনটি কাজ</h2>
      <div className={s.grid}>
        <div>
          {features.slice(0, 3).map((item, index) => (
            <button
              className={s.choice}
              key={item.id}
              aria-pressed={tab === index}
              onClick={() => setTab(index)}
            >
              #{bn.format(item.id)} · {item.title}
            </button>
          ))}
          <p>{features[tab].benefit}</p>
          <p>{features[tab].data}</p>
        </div>
        <article className={s.phone}>
          <small>GridWatch BD · সিলেট · ডেমো</small>
          {tab === 0 ? (
            <>
              <h3>উৎস ও কভারেজ</h3>
              {offices.map((item) => (
                <button
                  key={item.name}
                  aria-pressed={office === item}
                  onClick={() => setOffice(item)}
                >
                  {item.name}
                </button>
              ))}
              <h3>{office.name}</h3>
              <p>{office.status}</p>
              <p>{office.coverage}</p>
              <p>{office.source.updated}</p>
              <a href={office.source.url}>দপ্তরের বোর্ড ↗</a>
            </>
          ) : tab === 1 ? (
            <>
              <h3>দপ্তর বা ফিডার খুঁজুন</h3>
              <input
                type="search"
                aria-label="ডেমো দপ্তর খুঁজুন"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              {results.map((item) => (
                <p key={item.name}>
                  <a href={item.source.url}>{item.name} ↗</a>
                </p>
              ))}
              <p>ফিডার ম্যাপিং নেই।</p>
              <a href="/notices#sylhet-offices">আর্কাইভে খুঁজুন</a>
            </>
          ) : (
            <>
              <h3>প্রেস বিজ্ঞপ্তির প্রমাণ</h3>
              <a href={sources[9].url}>সিলেটভিউ-এর প্রতিবেদন ↗</a>
              <p>দপ্তর ও প্রকাশের সময় মূল প্রতিবেদনে মিলিয়ে নিন।</p>
              <p className={s.warning}>
                লাইন চালু ধরে চলুন। সময়ের আগেও বিদ্যুৎ ফিরতে পারে।
              </p>
              <details>
                <summary>সংশোধন ইতিহাস</summary>যাচাইকৃত সংশোধনের তথ্য নেই।
              </details>
            </>
          )}
        </article>
      </div>
    </section>
  );
}
export default function ResearchSections() {
  const [tier, setTier] = useState<Tier | "all">("all");
  const [origin, setOrigin] = useState("সব");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("priority");
  const [wrong, setWrong] = useState(false);
  const filtered = features.filter(
    (f) =>
      (tier === "all" || tier === f.tier) &&
      (origin === "সব" || origin === (f.id <= 12 ? "পুরোনো" : "নতুন")) &&
      normalize(
        [f.id, f.title, f.data, f.benefit, f.preview].join(" "),
      ).includes(normalize(query)),
  );
  if (sort === "number") filtered.sort((a, b) => a.id - b.id);
  function jump(key: Tier | "all") {
    setTier(key);
    setOrigin("সব");
    setQuery("");
    location.hash = "features-roadmap";
    document.getElementById("features-roadmap")?.scrollIntoView();
  }
  return (
    <>
      <section id="overview">
        <h2>একনজরে গবেষণার সিদ্ধান্ত</h2>
        <p>
          ২০ ডিসেম্বর ২০২৬-এর{" "}
          <a href="https://share.gemini.google/B2q6Y4ivBhWK">গবেষণার সারাংশ</a>{" "}
          অনুযায়ী সিলেটের মহল্লাভিত্তিক লাইভ সরকারি ফিড পাওয়া যায়নি। ঘোষিত
          সময় আর বাস্তবে বিদ্যুৎ যাওয়ার সময় আলাদাভাবে যাচাই করতে হবে। নিচের
          পর্যবেক্ষণগুলো ওই প্রতিবেদনের।
        </p>
        <div className={s.grid}>
          <article className={s.card}>
            <h3>বাস্তবায়নের অগ্রাধিকার</h3>
            <button className={s.donut} onClick={() => jump("all")}>
              ১৬টি কাজ
            </button>
            {tierKeys.map((key) => (
              <button key={key} onClick={() => jump(key)}>
                {tiers[key].label} ·{" "}
                {bn.format(features.filter((f) => f.tier === key).length)}
              </button>
            ))}
          </article>
          <article className={s.card}>
            <h3>পুরোনো ও নতুন প্রস্তাব</h3>
            {["পুরোনো", "নতুন"].map((label, index) => (
              <div key={label}>
                <p>{label} ৮টি</p>
                <div className={s.bar}>
                  {tierKeys.map((key) => {
                    const count = features.filter(
                      (f) => f.tier === key && f.id > 12 === Boolean(index),
                    ).length;
                    return (
                      <button
                        key={key}
                        style={{ flex: count }}
                        aria-label={label + " " + tiers[key].label}
                        title={tiers[key].label}
                        onClick={() => {
                          jump(key);
                          setOrigin(label);
                        }}
                      >
                        {bn.format(count)}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
            {tierKeys.map((key) => (
              <p key={key}>
                {tiers[key].label} · {tiers[key].description}
              </p>
            ))}
          </article>
        </div>
        <article className={s.card}>
          <h3>তারিখহীন পরিমাপ কীভাবে দেখাব?</h3>
          <button aria-pressed={wrong} onClick={() => setWrong(true)}>
            ভুল উদাহরণ
          </button>
          <button aria-pressed={!wrong} onClick={() => setWrong(false)}>
            GridWatch নীতি
          </button>
          <p role="status">
            {wrong
              ? "ভুল উদাহরণ · সিলেট ০ মেগাওয়াট। তারিখ ছাড়া এই মান বিভ্রান্তিকর।"
              : "সিলেট · তথ্য নেই। পরিমাপের তারিখ পাওয়া যায়নি।"}
          </p>
        </article>
      </section>
      <Audit />
      <section id="design-benchmarks">
        <h2>ডিজাইন উদাহরণ</h2>
        <p>
          এগুলো থেকে উপস্থাপনার ধারণা নেওয়া হয়েছে। সিলেটের তথ্যের উৎস উপরে
          দেওয়া আছে।
        </p>
        <div className={s.grid}>
          {benchmarks.map((item) => (
            <article key={item.name} className={s.card}>
              <small>{item.region}</small>
              <h3>{item.name}</h3>
              <p>{item.takeaway}</p>
              <p>{item.limit}</p>
              {item.links.map(([text, url]) => (
                <a key={url} href={url}>
                  {text} ↗{" "}
                </a>
              ))}
            </article>
          ))}
        </div>
      </section>
      <section id="features-roadmap">
        <h2>১৬টি কাজের রোডম্যাপ</h2>
        <p>
          সাত দিনের সূচি, অভিযোগের যোগাযোগ, ক্যালেন্ডার ও এলাকা-তারিখসহ শেয়ার
          আগের তালিকায় আলাদা রাখা হয়েছে।
        </p>
        <div className={s.filters}>
          <button aria-pressed={tier === "all"} onClick={() => setTier("all")}>
            সবগুলো
          </button>
          {tierKeys.map((key) => (
            <button
              key={key}
              aria-pressed={tier === key}
              onClick={() => setTier(key)}
            >
              {tiers[key].label}
            </button>
          ))}
        </div>
        <div className={s.filters}>
          {["সব", "পুরোনো", "নতুন"].map((key) => (
            <button
              key={key}
              aria-pressed={origin === key}
              onClick={() => setOrigin(key)}
            >
              {key}
            </button>
          ))}
          <select
            aria-label="সাজানোর ক্রম"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
          >
            <option value="priority">অগ্রাধিকার</option>
            <option value="number">নম্বর অনুযায়ী</option>
          </select>
        </div>
        <input
          type="search"
          placeholder="কাজ, উপকার বা তথ্য দিয়ে খুঁজুন"
          aria-label="কাজ খুঁজুন"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <p role="status">{bn.format(filtered.length)} / ১৬টি কাজ</p>
        <div className={s.grid}>
          {filtered.map((f) => (
            <article className={s.card} key={f.id}>
              <small>
                #{bn.format(f.id)} · {tiers[f.tier].label} ·{" "}
                {f.id > 12 ? "নতুন" : "পুরোনো"}
              </small>
              <h3>{f.title}</h3>
              <p>{f.benefit}</p>
              <details>
                <summary>প্রয়োজনীয় তথ্য ও প্রিভিউ</summary>
                <p>{f.data}</p>
                <p>{f.preview}</p>
              </details>
            </article>
          ))}
        </div>
      </section>
      <Preview />
      <button onClick={() => jump("now")}>
        এখন করা যায় এমন ৫টি কাজ দেখুন
      </button>
    </>
  );
}
