"use client";

import { useTranslations } from "./language";

import NextLink from "next/link";
import {
  usePathname,
  useRouter,
  useSearchParams as useNextSearchParams,
} from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ComponentProps,
} from "react";

// Keep the existing component contracts while all navigation uses Next App Router.
type LinkProps = Omit<ComponentProps<typeof NextLink>, "href"> & { to: string };
export function Link({ to, ...props }: LinkProps) {
  return <NextLink href={to} prefetch={false} {...props} />;
}
export function NavLink({
  to,
  end = false,
  className = "",
  ...props
}: LinkProps & { end?: boolean }) {
  const pathname = usePathname();
  const search = useNextSearchParams();
  const [target, query] = to.split("?");
  // Service sections are separate destinations. Area and filter parameters
  // only change the content of a destination.
  const section = new URLSearchParams(query).get("section");
  const active =
    (pathname === target || (!end && pathname.startsWith(target + "/"))) &&
    (!section || section === search.get("section"));
  return (
    <Link
      to={to}
      aria-current={active ? "page" : undefined}
      className={`${className}${active ? " active" : ""}`}
      {...props}
    />
  );
}
export function useNavigate() {
  const router = useRouter();
  return useCallback(
    (to: string, options?: { replace?: boolean }) => {
      // Call sites navigate internally; never accept an external or script URL.
      if (!to.startsWith("/") || to.startsWith("//") || to.includes("\\"))
        return;
      if (options?.replace) router.replace(to);
      else router.push(to);
    },
    [router],
  );
}
export function Navigate({
  to,
  replace = false,
}: {
  to: string;
  replace?: boolean;
}) {
  const t = useTranslations();
  const navigate = useNavigate();
  useEffect(() => navigate(to, { replace }), [navigate, to, replace]);
  return (
    <div className="loading-state" role="status">
      {t("পাতা খোলা হচ্ছে…")}
    </div>
  );
}
type QueryInput = URLSearchParams | Record<string, string>;
export function useSearchParams() {
  const current = useNextSearchParams();
  const query = current.toString();
  const params = useMemo(() => new URLSearchParams(query), [query]);
  const setParams = useCallback(
    (
      value: QueryInput | ((previous: URLSearchParams) => QueryInput),
      options?: { replace?: boolean },
    ) => {
      // Next integrates native history updates with useSearchParams. Using the
      // current URL avoids losing rapid consecutive changes to separate filters.
      const previous = new URLSearchParams(window.location.search);
      const next = new URLSearchParams(
        typeof value === "function" ? value(previous) : value,
      );
      const suffix = next.toString();
      window.history[options?.replace ? "replaceState" : "pushState"](
        null,
        "",
        window.location.pathname +
          (suffix ? `?${suffix}` : "") +
          window.location.hash,
      );
    },
    [],
  );
  return [params, setParams] as const;
}

const returnRoutes = new Set([
  "/",
  "/dashboard",
  "/activities",
  "/history",
  "/admin",
  "/notices",
  "/notifications",
  "/notifications/settings",
  "/sources",
  "/help",
  "/privacy",
  "/areas",
  "/tools",
  "/services",
  "/weather",
]);
export function safeReturnPath(value: string | null): string {
  if (
    !value ||
    value.length > 2048 ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    /[\\\u0000-\u001f\u007f]/.test(value)
  )
    return "/dashboard";
  try {
    const parsed = new URL(value, "https://gridwatch.invalid");
    if (
      parsed.origin !== "https://gridwatch.invalid" ||
      (!returnRoutes.has(parsed.pathname) &&
        !/^\/notifications\/[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}\/notice$/i.test(
          parsed.pathname,
        ))
    )
      return "/dashboard";
    return parsed.pathname + parsed.search;
  } catch {
    return "/dashboard";
  }
}
export function useCurrentPath() {
  const pathname = usePathname();
  const params = useNextSearchParams().toString();
  return pathname + (params ? `?${params}` : "");
}

// User-requested refresh for lists that do not use an interval.
export function usePageRevision() {
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const reload = () => setRevision((value) => value + 1);
    window.addEventListener("gridwatch-refresh", reload);
    return () => window.removeEventListener("gridwatch-refresh", reload);
  }, []);
  return revision;
}
