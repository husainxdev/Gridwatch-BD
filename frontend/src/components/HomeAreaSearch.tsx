"use client";

import { useLanguage } from "../language";

import { useRef, useState } from "react";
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
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
};

export function HomeAreaSearch({ cities }: { cities: string[] }) {
  const { locale, t } = useLanguage();
  const [query, setQuery] = useState("");
  const [listening, setListening] = useState(false);
  const [message, setMessage] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const { open } = useSelectedArea();

  function listen() {
    const browser = window as Window & {
      SpeechRecognition?: new () => Recognition;
      webkitSpeechRecognition?: new () => Recognition;
    };
    const Engine = browser.SpeechRecognition || browser.webkitSpeechRecognition;
    if (!Engine) {
      setMessage(t("এই ব্রাউজারে কথা বলে খোঁজা যায় না। এলাকার নাম লিখুন।"));
      input.current?.focus();
      return;
    }
    const recognition = new Engine();
    recognition.lang = locale === "bn" ? "bn-BD" : "en-US";
    recognition.onerror = () => {
      setMessage(t("কথা শোনা যায়নি। আবার চেষ্টা করুন বা এলাকার নাম লিখুন।"));
      setListening(false);
    };
    recognition.onend = () => setListening(false);
    recognition.onresult = (event) => {
      const text = event.results[0][0].transcript;
      setMessage("");
      setQuery(text);
      input.current?.focus();
    };
    try {
      recognition.start();
      setListening(true);
      setMessage(t("এলাকার নাম বলুন।"));
    } catch {
      setMessage(t("কথা বলে খোঁজা শুরু হয়নি। এলাকার নাম লিখুন।"));
    }
  }
  return (
    <div className="home-area-search">
      <form
        className="home-area-search-form"
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          if (input.current) open(input.current, query.trim());
        }}
      >
        <TextInput
          ref={input}
          id="home-area-search"
          aria-label={t("এলাকার নাম")}
          placeholder={t("এলাকার নাম লিখুন, যেমন: মিরবাজার, ওয়ার্ড ৫")}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <Button
          className="btn-outline"
          type="button"
          disabled={listening}
          aria-label={t("কথা বলে এলাকা খুঁজুন")}
          onClick={listen}
        >
          <LuMic aria-hidden="true" />
        </Button>
        <Button className="btn-primary">
          <LuSearch aria-hidden="true" />
          {t("খুঁজুন")}
        </Button>
      </form>
      {message && <p role="status">{t(message)}</p>}
      {!!cities.length && (
        <div
          className="civic-city-chips"
          role="group"
          aria-label={t("দ্রুত বাছুন")}
        >
          <span>{t("দ্রুত বাছুন")}</span>
          {cities.map((city) => (
            <Button
              type="button"
              className="btn-outline"
              key={city}
              onClick={(event) => open(event.currentTarget, city)}
            >
              {t(city)}
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}
