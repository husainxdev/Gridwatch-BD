"use client";

import { useLanguage } from "../language";

import { useEffect, useRef, useState } from "react";
import { useSelectedArea } from "../selected-area";
import { LuMic, LuSearch } from "../icons";
import { Button, TextInput } from "./ui";

type Recognition = {
  lang: string;
  onresult:
    | ((event: {
        results: ArrayLike<ArrayLike<{ transcript: string }>>;
      }) => void)
    | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  abort: () => void;
};

export function HomeAreaSearch({ cities }: { cities: string[] }) {
  const { locale, t } = useLanguage();
  const [narrow, setNarrow] = useState(true);
  const [ready, setReady] = useState(false);
  const [query, setQuery] = useState("");
  const [listening, setListening] = useState(false);
  const [message, setMessage] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const { open } = useSelectedArea();

  const activeRecognition = useRef<Recognition | null>(null);

  useEffect(() => {
    const media = window.matchMedia("(max-width: 640px)");
    const update = () => setNarrow(media.matches);
    update();
    media.addEventListener("change", update);
    setReady(true);
    return () => {
      media.removeEventListener("change", update);
      const recognition = activeRecognition.current;
      activeRecognition.current = null;
      recognition?.abort();
    };
  }, []);

  function cancelListening() {
    const recognition = activeRecognition.current;
    if (!recognition) return;
    activeRecognition.current = null;
    recognition.abort();
    setListening(false);
    setMessage("");
  }

  function listen() {
    if (activeRecognition.current) return;

    const browser = window as Window & {
      SpeechRecognition?: new () => Recognition;
      webkitSpeechRecognition?: new () => Recognition;
    };
    const Engine = browser.SpeechRecognition || browser.webkitSpeechRecognition;
    if (!Engine) {
      setMessage("এই ব্রাউজারে কথা বলে খোঁজা যায় না। এলাকার নাম লিখুন।");
      input.current?.focus();
      return;
    }

    try {
      const recognition = new Engine();
      recognition.lang = locale === "bn" ? "bn-BD" : "en-US";
      activeRecognition.current = recognition;
      let receivedResult = false;

      recognition.onerror = ({ error }) => {
        if (activeRecognition.current !== recognition) return;
        activeRecognition.current = null;
        setListening(false);
        const errors: Record<string, string> = {
          "not-allowed":
            "মাইকের অনুমতি বন্ধ। ব্রাউজারে অনুমতি দিন, অথবা এলাকার নাম লিখুন।",
          "service-not-allowed":
            "এই ব্রাউজারে ভয়েস সার্চ চালু নেই। এলাকার নাম লিখুন।",
          "audio-capture": "মাইক পাওয়া যায়নি। এলাকার নাম লিখুন।",
          "language-not-supported":
            "এই ব্রাউজারে এই ভাষায় ভয়েস সার্চ চলে না। এলাকার নাম লিখুন।",
          network:
            "ভয়েস সার্চে সংযোগের সমস্যা হয়েছে। আবার চেষ্টা করুন বা এলাকার নাম লিখুন।",
          "no-speech": "কথা শোনা যায়নি। আবার চেষ্টা করুন বা এলাকার নাম লিখুন।",
        };
        setMessage(
          errors[error] ?? "কথা বলে খোঁজা শুরু হয়নি। এলাকার নাম লিখুন।",
        );
        input.current?.focus();
      };
      recognition.onend = () => {
        if (activeRecognition.current !== recognition) return;
        activeRecognition.current = null;
        setListening(false);
        if (!receivedResult) {
          setMessage("কথা শোনা যায়নি। আবার চেষ্টা করুন বা এলাকার নাম লিখুন।");
        }
      };
      recognition.onresult = (event) => {
        if (activeRecognition.current !== recognition || receivedResult) return;
        const text = event.results[0]?.[0]?.transcript
          .replace(/[\s.,!?।…]+$/u, "")
          .trim();
        if (!text || !input.current) return;
        receivedResult = true;
        setMessage("");
        setQuery(text);
        open(input.current, text);
      };

      setListening(true);
      setMessage("এলাকার নাম বলুন।");
      recognition.start();
    } catch {
      activeRecognition.current = null;
      setListening(false);
      setMessage("কথা বলে খোঁজা শুরু হয়নি। এলাকার নাম লিখুন।");
    }
  }
  return (
    <div className="home-area-search">
      <label htmlFor="home-area-search">{t("এলাকার নাম খুঁজুন")}</label>
      <form
        className="home-area-search-form"
        role="search"
        aria-busy={!ready}
        onSubmit={(event) => {
          event.preventDefault();
          cancelListening();
          if (ready && input.current) open(input.current, query.trim());
        }}
      >
        <div className="home-area-search-field">
          <LuSearch className="search-icon" aria-hidden="true" />
          <TextInput
            ref={input}
            id="home-area-search"
            disabled={!ready}
            aria-label={t("এলাকার নাম")}
            placeholder={
              narrow
                ? t("এলাকা বা ওয়ার্ড")
                : locale === "en"
                  ? "Enter an area, e.g. Sylhet, Ward 1"
                  : "এলাকার নাম লিখুন, যেমন: সিলেট, ওয়ার্ড ১"
            }
            value={query}
            onChange={(event) => {
              cancelListening();
              setQuery(event.target.value);
            }}
          />
        </div>
        <Button
          className="btn-outline"
          type="button"
          disabled={!ready || listening}
          aria-label={t("কথা বলে এলাকা খুঁজুন")}
          onClick={listen}
        >
          <LuMic aria-hidden="true" />
        </Button>
        <Button className="btn-primary" disabled={!ready}>
          <LuSearch aria-hidden="true" />
          {t("খুঁজুন")}
        </Button>
      </form>
      {message && <p role="status">{t(message)}</p>}
      <div className="quick-places">
        {!!cities.length && (
          <div
            className="civic-city-chips"
            role="group"
            aria-label={t("দ্রুত বাছুন")}
          >
            {cities.map((city) => (
              <Button
                type="button"
                className="btn-outline"
                key={city}
                disabled={!ready}
                onClick={(event) => open(event.currentTarget, city)}
              >
                {t(city)}
              </Button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
