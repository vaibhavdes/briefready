"use client";

import dynamic from "next/dynamic";

// The receipt's id and key live in the link's "#" part, which only the browser can read.
const Receipt = dynamic(() => import("./Receipt"), { ssr: false });

export default function ReceiptClient() {
  return <Receipt />;
}
