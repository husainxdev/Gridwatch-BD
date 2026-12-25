"use client";

import { useLanguage } from "../language";

import { useEffect, useRef, useState } from "react";
import { useSelectedArea } from "../selected-area";
import { LuLocateFixed } from "react-icons/lu";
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

export function HomeAreaSearch() {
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
  const [locating, setLocating] = useState(false);
  function locate() {
    cancelListening();
    const bn = locale === "bn";
    function unavailable() {
      setLocating(false);
      setMessage(
        bn
          ? "অবস্থান পাওয়া যায়নি। এলাকার নাম লিখুন।"
          : "Location unavailable. Search by name.",
      );
      input.current?.focus();
    }
    if (!navigator.geolocation) return unavailable();
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLocating(false);
        if (!input.current) return;
        const distance = Math.hypot(
          (coords.latitude - 24.895) * 111,
          (coords.longitude - 91.87) * 101,
        );
        if (distance > 20 || coords.accuracy > 15000) {
          setMessage(
            bn
              ? "কাছের এলাকা মেলেনি। নাম লিখে খুঁজুন।"
              : "No nearby match. Search by name.",
          );
          return;
        }
        const name = bn ? "সিলেট" : "Sylhet";
        setQuery(name);
        open(input.current, name);
      },
      unavailable,
      { enableHighAccuracy: false, timeout: 7000, maximumAge: 60000 },
    );
  }
  return (
    <div className="home-area-search">
      <label className="sr-only" htmlFor="home-area-search">
        {t("এলাকার নাম খুঁজুন")}
      </label>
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
        <Button
          className="btn-outline voice-search"
          type="button"
          disabled={!ready || listening}
          aria-label={t("কথা বলে এলাকা খুঁজুন")}
          onClick={listen}
        >
          <LuMic aria-hidden="true" />
        </Button>
        <button
          type="button"
          className="locate"
          onClick={locate}
          disabled={!ready || locating}
          aria-label={locale === "bn" ? "আমার লোকেশন" : "My location"}
        >
          <LuLocateFixed aria-hidden="true" />
          <span>
            {locating ? "…" : locale === "bn" ? "আমার লোকেশন" : "My location"}
          </span>
        </button>
        <Button className="btn-primary" disabled={!ready}>
          <LuSearch aria-hidden="true" />
          <span className="sr-only">{t("খুঁজুন")}</span>
        </Button>
      </form>
      {message && <p role="status">{t(message)}</p>}
    </div>
  );
}
