"use client";
import { useEffect, type ReactNode } from "react";
import { LanguageProvider } from "../src/language";
import type { Locale } from "../src/locale";
import { LuCheck, LuX } from "../src/icons";
import { Toaster } from "react-hot-toast";
import App from "../src/App";
import { SelectedAreaProvider } from "../src/selected-area";
import { SessionProvider } from "../src/session";
import * as client from "../src/client";
import { pollInterval } from "../src/polling";

declare global {
  interface Window {
    __gridwatchTest?: Pick<
      typeof client,
      "api" | "acceptSession" | "withSessionLock" | "localInputTime"
    > & { pollInterval: number };
  }
}
export default function Providers({
  children,
  initialLocale,
}: {
  children: ReactNode;
  initialLocale: Locale;
}) {
  useEffect(() => {
    // Opt-in only for the isolated browser runner; no tokens or storage getters.
    if (process.env.NEXT_PUBLIC_E2E_TEST === "1") {
      window.__gridwatchTest = {
        api: client.api,
        localInputTime: client.localInputTime,
        acceptSession: client.acceptSession,
        withSessionLock: client.withSessionLock,
        pollInterval,
      };
    }
    return () => {
      delete window.__gridwatchTest;
    };
  }, []);
  // The shell renders while sessions are being checked. Protected routes
  // continue to use RequireUser before rendering any account content.
  return (
    <LanguageProvider initialLocale={initialLocale}>
      <SessionProvider>
        <>
          <SelectedAreaProvider>
            <App>{children}</App>
          </SelectedAreaProvider>
          <Toaster
            position="bottom-center"
            toastOptions={{
              style: {
                color: "var(--text)",
                background: "var(--dialog)",
                border: "1px solid var(--border)",
                borderRadius: "12px",
                boxShadow: "var(--shadow-md)",
              },
              success: { icon: <LuCheck aria-hidden="true" /> },
              error: { icon: <LuX aria-hidden="true" /> },
            }}
          />
        </>
      </SessionProvider>
    </LanguageProvider>
  );
}
