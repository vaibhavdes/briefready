"use client";

import dynamic from "next/dynamic";

// The whole tool lives in the browser (it reads saved drafts from
// localStorage), so there's nothing useful to render on the server.
const BriefReady = dynamic(() => import("./BriefReady"), { ssr: false });

export default function ClientApp() {
  return <BriefReady />;
}
