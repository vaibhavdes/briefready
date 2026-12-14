"use client";

import dynamic from "next/dynamic";

// The brief lives in the link's "#" part, which only the browser can read.
const BriefView = dynamic(() => import("./BriefView"), { ssr: false });

export default function BriefViewClient() {
  return <BriefView />;
}
