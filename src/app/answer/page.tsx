import type { Metadata } from "next";
import AnswerClient from "@/components/AnswerClient";

export const metadata: Metadata = {
  title: "Answer a few questions",
  description: "Pick or type your answers, then send them back.",
  robots: { index: false },
};

export default function AnswerPage() {
  return <AnswerClient />;
}
