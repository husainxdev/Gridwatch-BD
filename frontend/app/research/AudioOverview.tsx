"use client";

import { useEffect, useRef, useState } from "react";
import {
  LuMic,
  LuPause,
  LuPlay,
  LuRotateCcw,
  LuSkipBack,
  LuSkipForward,
  LuVolume2,
  LuVolumeX,
} from "react-icons/lu";
import timeline from "./audio-timeline.json";
import transcript from "./transcript.json";
import { bn, sections } from "./research-data";
import styles from "./research.module.css";

const speakers = {
  rahat: { name: "রাহাত", initial: "রা", role: "ডেটা বিশ্লেষক" },
  tania: { name: "তানিয়া", initial: "তা", role: "প্রোডাক্ট ও ইউএক্স" },
};

const clock = (seconds: number) =>
  `${bn.format(Math.floor(seconds / 60))}:${bn.format(Math.floor(seconds % 60)).padStart(2, "০")}`;

export default function AudioOverview() {
  const audio = useRef<HTMLAudioElement>(null);
  const transcriptList = useRef<HTMLOListElement>(null);
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(timeline.duration);
  const [playing, setPlaying] = useState(false);
  const [started, setStarted] = useState(false);
  const [ended, setEnded] = useState(false);
  const [error, setError] = useState(false);
  const [silent, setSilent] = useState(false);
  const [expanded, setExpanded] = useState(true);
  const [rate, setRate] = useState(1);
  const active = Math.max(
    0,
    timeline.starts.filter((start) => start <= position).length - 1,
  );

  useEffect(() => {
    if (!playing) return;
    const list = transcriptList.current;
    const row = list?.children[active] as HTMLElement | undefined;
    if (!list || !row) return;
    const offset =
      row.getBoundingClientRect().top - list.getBoundingClientRect().top;
    if (offset < 0 || offset + row.offsetHeight > list.clientHeight) {
      list.scrollTop += offset - 8;
    }
  }, [active, expanded, playing]);

  const play = () => {
    setError(false);
    void audio.current?.play().catch((reason: unknown) => {
      if (!(reason instanceof DOMException && reason.name === "AbortError"))
        setError(true);
    });
  };

  const seek = (seconds: number) => {
    const media = audio.current;
    if (!media) return;
    const time = Math.min(duration, Math.max(0, seconds));
    media.currentTime = time;
    setPosition(time);
    setEnded(false);
  };

  const selectTurn = (index: number, autoPlay = false) => {
    seek(timeline.starts[index] ?? 0);
    if (autoPlay) play();
  };

  function togglePlayback() {
    const media = audio.current;
    if (!media) return;
    if (!media.paused) {
      media.pause();
      return;
    }
    if (media.ended) seek(0);
    play();
  }

  const badge = ended
    ? "অডিও শেষ হয়েছে"
    : playing
      ? `${speakers[transcript[active].speaker as keyof typeof speakers].name} · ${silent ? "নীরব পাঠ চলছে" : "বলছেন"}`
      : started
        ? "বিরতিতে"
        : "শোনার জন্য প্রস্তুত";

  return (
    <section
      id="audio-overview"
      className={styles.intro}
      aria-labelledby="research-title"
    >
      <p className={styles.eyebrow}>
        <LuMic aria-hidden /> বাংলা অডিও ও গবেষণা ব্রিফিং
      </p>
      <h1 id="research-title">
        GridWatch BD (সিলেট): পরের ১৬টি কাজের অগ্রাধিকার ও সরকারি ডেটা বাস্তবতা
      </h1>
      <p className={styles.lede}>
        সিলেটে নিজের এলাকার বিদ্যুতের অবস্থা কতটা জানা যায়? রাহাত ও তানিয়ার
        কথোপকথনে শুনুন সরকারি তথ্যের সীমা, ১৬টি কাজের হিসাব ও সবার আগে কী করা
        যায়।
      </p>

      <article className={styles.player} aria-labelledby="episode">
        <div className={styles.deck}>
          <audio
            ref={audio}
            src="/research/sylhet-overview.mp3"
            preload="none"
            muted={silent}
            onLoadedMetadata={(event) => {
              if (Number.isFinite(event.currentTarget.duration))
                setDuration(event.currentTarget.duration);
            }}
            onTimeUpdate={(event) =>
              setPosition(event.currentTarget.currentTime)
            }
            onPlay={() => {
              setStarted(true);
              setEnded(false);
              setPlaying(true);
            }}
            onPause={() => setPlaying(false)}
            onEnded={() => {
              setPlaying(false);
              setEnded(true);
            }}
            onError={() => setError(true)}
          />
          <div className={styles.episode}>
            <div className={styles.avatars} aria-hidden="true">
              <span className={styles.avatar}>রা</span>
              <span className={styles.avatar} data-speaker="tania">
                তা
              </span>
            </div>
            <div>
              <h2 id="episode">
                সিলেটে ডেটা আছে কি নেই? ১৬ কাজের বাস্তব হিসাব
              </h2>
              <p>
                রাহাত ও তানিয়া · {bn.format(transcript.length)}টি সংলাপ · ২০
                ডিসেম্বর ২০২৬-এর গবেষণা
              </p>
            </div>
          </div>
          <p className={styles.playerStatus} role="status">
            <span />
            {badge}
          </p>
          <div className={styles.waveform}>
            <div aria-hidden="true" className={styles.waveBars}>
              {timeline.peaks.map((height, index) => (
                <span
                  key={index}
                  data-elapsed={
                    index / timeline.peaks.length < position / duration
                  }
                  style={{ height: `${Math.max(8, height * 95)}%` }}
                />
              ))}
            </div>
            <div className={styles.scrub}>
              <span>{clock(position)}</span>
              <input
                type="range"
                min={0}
                max={duration}
                step={0.1}
                value={position}
                onChange={(event) => seek(event.currentTarget.valueAsNumber)}
                aria-label="অডিওর অবস্থান"
                aria-valuetext={clock(position)}
              />
              <span>{clock(duration)}</span>
            </div>
          </div>
          <div className={styles.playerControls}>
            <div className={styles.transport}>
              <button
                type="button"
                aria-label="আগের সংলাপ"
                title="আগের সংলাপ"
                disabled={active === 0}
                onClick={() => selectTurn(active - 1)}
              >
                <LuSkipBack aria-hidden />
              </button>
              <button
                type="button"
                className={styles.play}
                onClick={togglePlayback}
              >
                {playing ? <LuPause aria-hidden /> : <LuPlay aria-hidden />}
                {playing ? "বিরতি" : "চালু করুন"}
              </button>
              <button
                type="button"
                aria-label="পরের সংলাপ"
                title="পরের সংলাপ"
                disabled={active === transcript.length - 1}
                onClick={() => selectTurn(active + 1)}
              >
                <LuSkipForward aria-hidden />
              </button>
              <button
                type="button"
                aria-label="প্রথম থেকে শুরু"
                title="প্রথম থেকে শুরু"
                onClick={() => selectTurn(0, true)}
              >
                <LuRotateCcw aria-hidden />
                <span className={styles.restartText}>আবার</span>
              </button>
            </div>
            <div className={styles.audioSettings}>
              <label>
                গতি{" "}
                <select
                  value={rate}
                  onChange={(event) => {
                    const speed = Number(event.currentTarget.value);
                    setRate(speed);
                    if (audio.current) audio.current.playbackRate = speed;
                  }}
                >
                  <option value={0.75}>০.৭৫×</option>
                  <option value={1}>১.০×</option>
                  <option value={1.25}>১.২৫×</option>
                  <option value={1.5}>১.৫×</option>
                </select>
              </label>
              <button
                type="button"
                aria-pressed={silent}
                onClick={() => setSilent(!silent)}
              >
                {silent ? <LuVolumeX aria-hidden /> : <LuVolume2 aria-hidden />}{" "}
                নীরব পাঠ
              </button>
            </div>
          </div>
          {error && (
            <p role="alert" className={styles.audioError}>
              অডিও চালু করা যায়নি। আবার চালু করুন, অথবা নিচে সংলাপ পড়ুন।
            </p>
          )}
        </div>
        <nav className={styles.chapterNav} aria-label="অডিও আলোচনার বিষয়">
          {sections.slice(1).map(([id, text], index) => (
            <button
              key={id}
              type="button"
              onClick={() => selectTurn([0, 3, 7, 9, 11][index], true)}
            >
              {text}
            </button>
          ))}
        </nav>
        <div className={styles.transcript}>
          <div className={styles.transcriptHead}>
            <h3>কথোপকথনের লিখিত রূপ</h3>
            <button
              type="button"
              aria-expanded={expanded}
              aria-controls="research-transcript"
              onClick={() => setExpanded(!expanded)}
            >
              {expanded ? "ভাঁজ করুন" : "খুলুন"}
            </button>
          </div>
          {expanded && (
            <ol
              ref={transcriptList}
              id="research-transcript"
              className={styles.transcriptList}
            >
              {transcript.map((turn, index) => {
                const speaker = speakers[turn.speaker as keyof typeof speakers];
                return (
                  <li key={turn.text} data-current={active === index}>
                    <span
                      className={styles.avatar}
                      data-speaker={turn.speaker}
                      aria-hidden
                    >
                      {speaker.initial}
                    </span>
                    <div>
                      <div className={styles.turnHead}>
                        <span>
                          <strong>{speaker.name}</strong> · {speaker.role}
                        </span>
                        <a href={`#${turn.section}`}>
                          {turn.link} <span aria-hidden>↗</span>
                        </a>
                      </div>
                      <p>{turn.text}</p>
                      <button
                        type="button"
                        aria-current={active === index ? "step" : undefined}
                        onClick={() => selectTurn(index, true)}
                      >
                        <LuPlay aria-hidden /> সংলাপ {bn.format(index + 1)} ·{" "}
                        {clock(timeline.starts[index])}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      </article>
    </section>
  );
}
