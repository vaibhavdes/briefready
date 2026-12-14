import type { Metadata } from "next";
import ReceiptClient from "@/components/ReceiptClient";

export const metadata: Metadata = { title: "Sign-off receipt", robots: { index: false } };

export default function ReceiptPage() {
  return <ReceiptClient />;
}
