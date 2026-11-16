"use client";

const pending = new Set<symbol>();
const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) listener();
}

export function subscribeToNavigationLoading(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const getNavigationLoadingSnapshot = () => pending.size > 0;
export const getNavigationLoadingServerSnapshot = () => false;

// Each link, router transition and streaming fallback owns its cleanup. One
// completed navigation cannot hide another navigation that is still pending.
export function beginNavigationLoading() {
  const token = Symbol("navigation");
  pending.add(token);
  if (pending.size === 1) notify();

  return () => {
    if (pending.delete(token) && pending.size === 0) notify();
  };
}
