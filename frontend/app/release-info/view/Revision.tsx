"use client";
import { useState } from "react";
import { LuCopy, LuCheck } from "../../../src/icons";

export function Revision({ value, bn }: { value: string; bn: boolean }) {
  const [result, setResult] = useState<"idle" | "done" | "error">("idle");
  if (value === "unversioned")
    return <span>{bn ? "সংস্করণ জানা যায়নি" : "Revision unavailable"}</span>;
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setResult("done");
    } catch {
      setResult("error");
    }
  }
  return (
    <>
      <div className="revision-code">
        <code dir="ltr" translate="no">
          {value.slice(0, 20)}
          <wbr />
          {value.slice(20)}
        </code>
        <button
          type="button"
          onClick={copy}
          aria-label={bn ? "পুরো কমিট আইডি কপি করুন" : "Copy full commit ID"}
        >
          {result === "done" ? <LuCheck aria-hidden /> : <LuCopy aria-hidden />}
        </button>
      </div>
      <span role="status">
        {result === "done"
          ? bn
            ? "কপি হয়েছে"
            : "Copied"
          : result === "error"
            ? bn
              ? "আইডি নির্বাচন করে কপি করুন"
              : "Select the ID to copy it manually"
            : ""}
      </span>
    </>
  );
}
