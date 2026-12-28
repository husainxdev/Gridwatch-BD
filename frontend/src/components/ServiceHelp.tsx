"use client";
import { useEffect, useState } from "react";

type InstallEvent = Event & { prompt: () => Promise<unknown> };

export function InstallApp({ en }: { en: boolean }) {
  const [offer, setOffer] = useState<InstallEvent>();
  const [installed, setInstalled] = useState(false);
  useEffect(() => {
    function capture(event: Event) {
      event.preventDefault();
      setOffer(event as InstallEvent);
    }
    function done() {
      setInstalled(true);
      setOffer(undefined);
    }
    if (
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone
    )
      done();
    window.addEventListener("beforeinstallprompt", capture);
    window.addEventListener("appinstalled", done);
    return () => {
      window.removeEventListener("beforeinstallprompt", capture);
      window.removeEventListener("appinstalled", done);
    };
  }, []);
  return (
    <details className="panel gw-help">
      <summary>
        {en ? "Install GridWatch BD" : "GridWatch BD ইনস্টল করুন"}
      </summary>
      {installed ? (
        <p role="status">{en ? "Running as an app" : "অ্যাপ হিসেবে চলছে"}</p>
      ) : (
        <>
          {offer && (
            <button
              type="button"
              className="btn-primary"
              onClick={async () => {
                try {
                  await offer.prompt();
                } catch {
                  /* Manual steps remain visible. */
                } finally {
                  setOffer(undefined);
                }
              }}
            >
              {en ? "Install app" : "ইনস্টল করুন"}
            </button>
          )}
          <p>
            Android · Chrome → ⋮ →{" "}
            {en
              ? "Install app or Add to Home screen"
              : "অ্যাপ ইনস্টল বা হোম স্ক্রিনে যোগ করুন"}
          </p>
          <p>
            iPhone · Safari →{" "}
            {en
              ? "Share → Add to Home Screen → Add"
              : "শেয়ার → হোম স্ক্রিনে যোগ করুন → যোগ করুন"}
          </p>
        </>
      )}
    </details>
  );
}

export function MappingFeedback({ en }: { en: boolean }) {
  const [kind, setKind] = useState("Missing area");
  const query = new URLSearchParams({
    title: "[Area review] " + kind,
    body: "Public area or ward name and district:\n\nWhat needs review:\n\nPublic official source (if available):\n\nPlease omit personal information.",
  });
  return (
    <details className="panel gw-help">
      <summary>
        {en
          ? "Report missing or incorrect area information"
          : "এলাকার তথ্য নেই বা ভুল?"}
      </summary>
      <label>
        {en ? "Issue" : "সমস্যা"}{" "}
        <select value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="Missing area">
            {en ? "Missing area" : "এলাকা নেই"}
          </option>
          <option value="Incorrect mapping">
            {en ? "Incorrect mapping" : "ভুল সংযোগ এলাকা"}
          </option>
          <option value="Incorrect information">
            {en ? "Incorrect information" : "ভুল তথ্য"}
          </option>
        </select>
      </label>
      <p>
        {en
          ? "GitHub issues are public. Add only the public area name, district and source. Omit home addresses, phone numbers and account details. Your draft is not submitted until you send it on GitHub."
          : "GitHub-এ অভিযোগ সবার জন্য উন্মুক্ত। শুধু এলাকার নাম, জেলা ও প্রকাশ্য সূত্র দিন। বাসার ঠিকানা, ফোন বা অ্যাকাউন্টের তথ্য দেবেন না। GitHub-এ জমা দিলে তবেই পাঠানো হবে।"}
      </p>
      <a
        rel="noreferrer"
        href={"https://github.com/husainxdev/Gridwatch-BD/issues/new?" + query}
      >
        {en ? "Review draft on GitHub" : "GitHub-এ খসড়া দেখুন"} ↗
      </a>
    </details>
  );
}
