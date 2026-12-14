"use client";

import { useEffect } from "react";

// Tells the status page when a script breaks in a visitor's browser: the page
// and the kind of error only, never anything typed. At most three per visit.
export default function ReportErrors() {
  useEffect(() => {
    let sent = 0;
    const report = (kind: string) => {
      if (sent++ >= 3) return;
      const page = window.location.pathname.split("/")[1] || "home";
      const body = JSON.stringify({ page, kind: kind.replace(/["'`][^"'`]*["'`]/g, "…").slice(0, 80) });
      navigator.sendBeacon?.("/api/status/report", new Blob([body], { type: "application/json" }));
    };
    const onError = (e: ErrorEvent) => report(e.error?.name ? `${e.error.name}: ${e.message}` : e.message || "error");
    const onReject = (e: PromiseRejectionEvent) => report(e.reason instanceof Error ? `${e.reason.name}: ${e.reason.message}` : "unhandled rejection");
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onReject);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onReject);
    };
  }, []);
  return null;
}
