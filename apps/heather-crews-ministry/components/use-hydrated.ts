"use client";

import { useSyncExternalStore } from "react";

const noSubscription = () => () => {};

/** True once React runs in the browser; false while rendering the static
 * page, so controls that need JavaScript are left out of the HTML. */
export function useHydrated() {
  return useSyncExternalStore(
    noSubscription,
    () => true,
    () => false,
  );
}
