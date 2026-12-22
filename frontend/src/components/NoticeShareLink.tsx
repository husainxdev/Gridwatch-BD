"use client";

import { useState } from "react";
import { useLanguage } from "../language";
import { buildNoticeShareUrl, type NoticeScheduleView } from "../notice-share";
import { Button, Field, TextInput } from "./ui";

type Props = { area: string; day: string; view: NoticeScheduleView };

type CopyResult =
  | { kind: "idle" }
  | { kind: "copied" }
  | { kind: "manual"; value: string }
  | { kind: "invalid" };

export function NoticeShareLink(props: Props) {
  return (
    <ShareButton
      key={JSON.stringify([props.area, props.day, props.view])}
      {...props}
    />
  );
}

function ShareButton({ area, day, view }: Props) {
  const { locale } = useLanguage();
  const en = locale === "en";
  const [result, setResult] = useState<CopyResult>({ kind: "idle" });

  async function copy() {
    const link = buildNoticeShareUrl(window.location.origin, {
      area,
      day,
      view,
    });
    if (!link) {
      setResult({ kind: "invalid" });
      return;
    }
    try {
      await navigator.clipboard.writeText(link);
      setResult({ kind: "copied" });
    } catch {
      setResult({ kind: "manual", value: link });
    }
  }

  return (
    <div>
      <Button type="button" className="btn-outline" onClick={() => void copy()}>
        {en ? "Copy notice link" : "নোটিশের লিংক কপি করুন"}
      </Button>
      {result.kind === "copied" && (
        <p role="status">
          {en ? "Notice link copied." : "নোটিশের লিংক কপি হয়েছে।"}
        </p>
      )}
      {result.kind === "invalid" && (
        <p role="status">
          {en
            ? "This area or date could not be shared."
            : "এই এলাকা বা তারিখের লিংক তৈরি করা যায়নি।"}
        </p>
      )}
      {result.kind === "manual" && (
        <>
          <p role="status">
            {en
              ? "Could not copy automatically. Copy the link below."
              : "নিজে থেকে কপি করা যায়নি। নিচের লিংকটি কপি করুন।"}
          </p>
          <Field label={en ? "Notice link to copy" : "কপি করার নোটিশের লিংক"}>
            <TextInput
              readOnly
              value={result.value}
              onFocus={(event) => event.currentTarget.select()}
            />
          </Field>
        </>
      )}
    </div>
  );
}
