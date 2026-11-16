"use client";

import { useRouter as useNextRouter } from "next/navigation";
import { useEffect, useMemo, useTransition } from "react";
import { beginNavigationLoading } from "./navigation-loading";

export function useNavigationPending(pending: boolean) {
  useEffect(() => {
    if (pending) return beginNavigationLoading();
  }, [pending]);
}

// Keep the Next.js router API while sharing feedback for button-driven routing.
export function useRouter() {
  const router = useNextRouter();
  const [pending, startTransition] = useTransition();
  useNavigationPending(pending);

  return useMemo(
    () => ({
      ...router,
      push: (...args: Parameters<typeof router.push>) =>
        startTransition(() => router.push(...args)),
      replace: (...args: Parameters<typeof router.replace>) =>
        startTransition(() => router.replace(...args)),
      back: () => startTransition(() => router.back()),
      forward: () => startTransition(() => router.forward()),
      refresh: () => startTransition(() => router.refresh()),
    }),
    [router],
  );
}
