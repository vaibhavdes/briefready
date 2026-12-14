import type { Metadata } from "next";
import BriefViewClient from "@/components/BriefViewClient";

export const metadata: Metadata = {
  title: "Project brief",
  description: "A project brief shared from BriefReady.",
  robots: { index: false },
};

export default function SharedBriefPage() {
  return <BriefViewClient />;
}
