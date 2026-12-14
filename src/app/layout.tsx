import type { Metadata } from "next";
import { Instrument_Sans, Newsreader, Noto_Sans_Devanagari, Noto_Serif_Devanagari } from "next/font/google";
import ReportErrors from "@/components/ReportErrors";
import "./globals.css";

// Client's words are set in Newsreader; everything the tool says is in Instrument Sans.
const newsreader = Newsreader({ subsets: ["latin"], variable: "--font-newsreader", style: ["normal", "italic"] });
const instrument = Instrument_Sans({ subsets: ["latin"], variable: "--font-instrument" });
// Hindi messages and questions.
const deva = Noto_Serif_Devanagari({ subsets: ["devanagari"], variable: "--font-deva", weight: ["400", "600"] });
const devaSans = Noto_Sans_Devanagari({ subsets: ["devanagari"], variable: "--font-deva-sans", weight: ["400", "500", "600"] });

export const metadata: Metadata = {
  title: "BriefReady: review a vague project request",
  description:
    "Paste a client's project request in English, Hinglish or Hindi and see what's confirmed, unclear, missing or not wanted, with an editable brief, questions to send back, and a brief that updates when the client replies.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${newsreader.variable} ${instrument.variable} ${deva.variable} ${devaSans.variable}`}>
      <body className="min-h-screen antialiased">
        {children}
        <ReportErrors />
      </body>
    </html>
  );
}
