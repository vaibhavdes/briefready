"use client";

import dynamic from "next/dynamic";

// The questions live in the link's "#" part, which only the browser can read.
const AnswerForm = dynamic(() => import("./AnswerForm"), { ssr: false });

export default function AnswerClient() {
  return <AnswerForm />;
}
