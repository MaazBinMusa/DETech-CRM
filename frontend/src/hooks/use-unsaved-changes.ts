"use client";

import { useEffect, useRef } from "react";

const leaveWarning = "You have unsaved changes. Leave this page and discard them?";

export function confirmLeaveWithUnsavedChanges() {
  return window.confirm(leaveWarning);
}

export function useUnsavedChanges(isDirty: boolean) {
  const currentUrl = useRef("");
  const currentHistoryState = useRef<unknown>(null);

  useEffect(() => {
    if (!isDirty) return;
    currentUrl.current = window.location.href;
    currentHistoryState.current = window.history.state;

    const handleClick = (event: MouseEvent) => {
      if (!(event.target instanceof Element)) return;
      const link = event.target.closest<HTMLAnchorElement>("a[href]");
      if (!link || link.target && link.target !== "_self" || link.hasAttribute("download")) return;

      const destination = new URL(link.href, window.location.href);
      if (destination.origin !== window.location.origin || destination.href === window.location.href) return;
      if (confirmLeaveWithUnsavedChanges()) return;

      event.preventDefault();
      event.stopImmediatePropagation();
    };

    const handlePopState = (event: PopStateEvent) => {
      if (confirmLeaveWithUnsavedChanges()) return;

      event.stopImmediatePropagation();
      window.history.pushState(currentHistoryState.current, "", currentUrl.current);
    };

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };

    document.addEventListener("click", handleClick, true);
    window.addEventListener("popstate", handlePopState, true);
    window.addEventListener("beforeunload", handleBeforeUnload);

    return () => {
      document.removeEventListener("click", handleClick, true);
      window.removeEventListener("popstate", handlePopState, true);
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [isDirty]);
}
