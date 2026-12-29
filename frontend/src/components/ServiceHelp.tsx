"use client";
import { api, ApiError } from "../client";
import { useSession } from "../session";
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
  const { user } = useSession();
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
      {user && (
        <ReviewForm
          key={user.id}
          admin={user.role === "admin"}
          kind={kind}
          en={en}
        />
      )}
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

type Ticket = {
  id: string;
  area: string;
  district: string;
  reason: "missing" | "mapping" | "information";
};
function ReviewForm({
  admin,
  en,
  kind,
}: {
  admin: boolean;
  en: boolean;
  kind: string;
}) {
  const [busy, setBusy] = useState(false),
    [status, setStatus] = useState(""),
    [items, setItems] = useState<Ticket[]>();
  const details = {
    missing: en ? "Missing area" : "এলাকা নেই",
    mapping: en ? "Incorrect mapping" : "ভুল সংযোগ এলাকা",
    information: en ? "Incorrect information" : "ভুল তথ্য",
  };
  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setStatus("");
    try {
      await action();
    } catch (error) {
      setStatus(
        error instanceof ApiError && error.status === 429
          ? en
            ? "Please wait 10 minutes."
            : "১০ মিনিট পরে চেষ্টা করুন।"
          : en
            ? "Check the public place names and try again."
            : "প্রকাশ্য এলাকার নাম যাচাই করে আবার চেষ্টা করুন।",
      );
    } finally {
      setBusy(false);
    }
  }
  const queue = "/api/admin/area-feedback";
  return (
    <div className="gw-review">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget,
            fields = new FormData(form);
          const reason =
            kind === "Missing area"
              ? "missing"
              : kind === "Incorrect mapping"
                ? "mapping"
                : "information";
          void run(async () => {
            await api("/api/areas/feedback", {
              method: "POST",
              body: JSON.stringify({
                reason,
                area: fields.get("area"),
                district: fields.get("district"),
              }),
            });
            form.reset();
            setStatus(
              en
                ? "Submitted for review. No boundaries changed."
                : "পর্যালোচনার জন্য জমা হয়েছে। কোনো সীমানা বদলায়নি।",
            );
          });
        }}
      >
        <p>
          {en
            ? "Only public names. No addresses or phone numbers. This submission is linked to your account and sent to moderators."
            : "শুধু প্রকাশ্য নাম লিখুন। ঠিকানা বা ফোন দেবেন না। অনুরোধটি অ্যাকাউন্টের সঙ্গে যুক্ত থাকবে এবং পর্যালোচকদের কাছে যাবে।"}
        </p>
        <label>
          {en ? "Area or ward" : "এলাকা বা ওয়ার্ড"}
          <input
            name="area"
            minLength={2}
            maxLength={85}
            required
            disabled={busy}
          />
        </label>
        <label>
          {en ? "District" : "জেলা"}
          <input
            name="district"
            minLength={2}
            maxLength={50}
            required
            disabled={busy}
          />
        </label>
        <button type="submit" disabled={busy}>
          {en ? "Send for review" : "পর্যালোচনায় পাঠান"}
        </button>
      </form>
      {admin && (
        <>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              void run(async () => setItems(await api<Ticket[]>(queue)))
            }
          >
            {en ? "Load pending reviews" : "অপেক্ষমাণ অনুরোধ দেখুন"}
          </button>
          {items?.length === 0 && (
            <p>{en ? "Queue empty" : "কোনো অনুরোধ নেই"}</p>
          )}
          {items?.map((item) => (
            <p key={item.id}>
              {details[item.reason]} · {item.area}, {item.district}{" "}
              <button
                disabled={busy}
                type="button"
                onClick={() =>
                  void run(async () => {
                    await api(queue + "/" + item.id + "/review", {
                      method: "POST",
                    });
                    setItems(items.filter((i) => i.id !== item.id));
                  })
                }
              >
                {en ? "Mark reviewed" : "পর্যালোচনা শেষ"}
              </button>
            </p>
          ))}
        </>
      )}
      <p role="status">{busy ? (en ? "Working…" : "অপেক্ষা করুন…") : status}</p>
    </div>
  );
}
