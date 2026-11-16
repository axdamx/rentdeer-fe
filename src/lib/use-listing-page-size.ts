"use client";

import { useSyncExternalStore } from "react";
import { MOBILE_LISTINGS_PAGE_SIZE } from "./property-search";

const mobileQuery = "(max-width: 700px)";
function subscribe(onChange: () => void) {
  const media = window.matchMedia(mobileQuery);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}
const getSnapshot = () => window.matchMedia(mobileQuery).matches;
const getServerSnapshot = () => null;

export function useListingPageSize(desktopSize: number) {
  const mobile = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );
  // Wait for the viewport before fetching, so phones never request a desktop page.
  return mobile === null
    ? null
    : mobile
      ? MOBILE_LISTINGS_PAGE_SIZE
      : desktopSize;
}
