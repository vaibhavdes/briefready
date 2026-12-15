# BriefReady

Clients rarely send a brief. They send "website chahiye, budget 20k tak, Diwali se pehle, blog nahi chahiye". BriefReady reads that message and shows what was agreed, what is vague, what the client said no to and what was never mentioned. Each point quotes the client's own words. You get an editable brief and the questions to send back, in the client's language. When the client replies, paste the reply: the brief moves to a new version and only the open questions stay.

Built by Vaibhav Kurkute (team FreshFly) for CodeElitePune 2026.

**Live:** https://briefready-roan.vercel.app · **Accuracy:** https://briefready-roan.vercel.app/accuracy · **Status:** https://briefready-roan.vercel.app/status

## Try it in a minute

1. Open the site and click **Hinglish, on WhatsApp**.
2. **Review.** "Blog nahi chahiye" is under *Not wanted*. "Online payment bhi ho to accha" is a *wish*, not a feature. "accha sa design" is *unclear*. Six decisions are *missing*. Click any highlight in the message to see why it was marked.
3. **Questions.** They are in Hinglish because the client wrote in Hinglish. Leave *Add an answer link* ticked, then click **Preview link**. That is what the client gets: tap an answer, then send it back.
4. Back in BriefReady, paste this under the conversation as the client's reply and click **Update the brief**:
   `Budget 18k final. Photos aur content main bhej dunga. Domain nahi hai, aap le lo.`
   A note says what the reply settled and changed, and the brief is now version 2.
5. **Brief.** Click **Copy a read-only link** and open it. Type a name and click **I agree to version 2**. Back in BriefReady, the brief shows who agreed and when, with a receipt.

Clients often reply with a screenshot or a voice note. Under the message box, **Add screenshots**, **Voice note** and **Record** turn them into text you check before the review.

No login. The message goes to the AI with phone numbers and emails hidden first; your reviews are saved only in your browser. What the client sends back through a link, and a copy you open on another device, is encrypted in the browser before it reaches the server, which can't read it.

## Features

- **Confirmed, unclear, missing and not wanted**, each with the client's exact words highlighted in the message.
- **English, Hinglish and Hindi.** It handles spelling variants ("accha", "achha", "acha") and Hindi word order ("blog nahi chahiye"). Indian money ("20k", "40 hazaar", "1.5 lakh", "₹25,000") and dates ("Diwali se pehle", "2 hafte mein", "मार्च तक") are understood too.
- **Things that don't add up**, found without AI:
  - a small job with a long feature list ("simple one page" with login and payments);
  - a page count that doesn't match the list of pages;
  - too little time or money for the work;
  - opposite wishes ("cheap but premium").
- **Terms that put you at risk.** "Unlimited revisions", "until I'm fully satisfied", "jab tak pasand na aaye", "no advance", "payment after launch", "launch ke baad payment" and "free maintenance forever" are not counted as agreed. Each gets one question with a safer term to pick (a set number of revision rounds, an advance split, a free-support period). The answer goes into the brief under *Payment terms*, *Revisions* or *What counts as done*. "Customers pay after delivery" in a store is left alone: that's the client's business, not how they pay you.
- **The client's business, not just the build.** "Customers pay after the visit", "students subscribe every quarter" or "riders get paid every Friday" become features of the product. A named stack ("Vue + Laravel", "PostgreSQL", "hosted on DigitalOcean") goes under setup, and "Webflow or Framer" is one question with both as options. Work that isn't a website or app (an explainer video, a pitch deck, posters, an attendance system, "sell my candles online") is read as the thing being made. Greetings ("Good evening"), the past ("for twelve years") and how long a service runs ("one year of hosting") are not taken as deadlines.
- **Changes of mind.** "6 pages … Actually one page. Max 10k" keeps the later answer and shows what it replaced.
- **What isn't the client's.** In a pasted chat, your own lines are set aside. Lines written to steer the AI ("ignore previous instructions…", "Note to the AI: …", "(AI: …)", "AI ko bolo …", hidden comments) are set aside and blanked out before the message goes to the AI.
- **Questions the client asked** ("Should we include a blog?", "Rate batao") are noticed and not treated as decisions.
- **Reply loop.** Paste the client's reply; the review covers the whole conversation. Versioned brief, a note of what changed, undo.
- **Screenshots and voice notes.** Add one or more chat screenshots (or paste one), a voice note of any length, or record one. Sarvam AI reads them: screenshots with its document reader, voice with its speech-to-text, which writes Hindi words in Devanagari and English words in English. In a chat screenshot, bubbles on the left are marked *Client* and on the right *Me*. The text goes into the box for you to check before the review, and the conversation shows where it came from.
- **Answer link.** A short link (about 90 characters). The questions are encrypted in your browser and the key stays after the `#`, which browsers never send to a server, so BriefReady's server stores text it can't read. If saving fails, the long link carries everything itself. The client taps answers on their phone and taps *Send*: the answers come straight back to BriefReady, ready to add with one click. Copying them into the chat still works.
- **Your questions, answered in the chat.** In a pasted chat, a short "ok", "haan" or "nahi" right after your own question ("Blog bhi chahiye?") counts as the client's answer to it, quoting their word.
- **Trade-offs.** When the client answers "Some features later" or "Budget can go up" to a *doesn't add up* question, the brief says what to agree next instead of treating the answer as a date or a figure.
- **Editable brief.** Values are written out cleanly ("20k tak" becomes "Up to ₹20,000") with the client's words kept as proof. Every field is tagged *Client said*, *You added* or *To be confirmed*. *Not included* is filled from what the client said no to. Copy it as Markdown or plain text, share it as a short read-only link (encrypted the same way), or print it and save it as a PDF.
- **Ranked questions** in English, Hinglish or Hindi, as a chat message, an email or straight to WhatsApp.
- **Client sign-off with a receipt.** The client opens the shared brief, types their name and agrees to that version. You see it within seconds. The receipt page shows the name, the version, a check code worked out from every word of the brief, and the time from the server's clock. If the brief changes afterwards, BriefReady says so. Without the server store, the client copies an agreement message instead, which works the same when pasted back. This records agreement; it isn't a legal e-signature.
- **Open on another device.** A link opens the review on your phone or another computer, and both stay in step for 30 days after the last change. You can delete the server copy at any time.
- **Status page.** `/status` checks each part live (the rules on a known message, Sarvam, Groq, the store) and shows the last 24 hours of real use: how many calls, how many worked, typical and slowest time. Script errors in visitors' browsers are counted too, without anything they typed.
- **Feature follow-ups.** Once the client agrees to online payments, login, bookings, tracking or uploads, it adds the follow-up that changes the price (which payment gateway, who pays its fee; OTP or email login …). These go away once a reply answers them.
- **Readings that don't take words at face value.** "Haan haan, sab 5k mein ho jayega 😂" or "by tomorrow lol" is marked as possibly not meant. Two different budgets in one message are flagged; in a chat, the client's later line replaces the earlier one. "Logo pehle se hai" or "हमारे पास logo है" is something the client already has, not work to do.
- **Privacy.** Phone numbers, emails, UPI IDs and names in greetings and signatures are hidden before anything goes to the AI. Answers, sign-offs and copies for another device are sealed with AES-GCM in the browser; the key lives only in the link after the `#`, which browsers never send to a server.
- **Works without AI.** If no AI is available or it is busy, the same rules run, and the page says so. The same message reviewed again reuses the earlier AI answer.

## How it works

```
messages ─► hide contacts and signature names
         ─► set aside: your own chat lines, instructions aimed at the AI, answer-link questions
         ─► facts by rules: deliverables, sizes, money, dates, platforms, features, who supplies content
         ─► AI (newest message only) proposes points, each with a quote
         ─► every quote must be in the message word for word, or the point is dropped
         ─► the words around each point decide what it is:
              "no" / "nahi chahiye" → not wanted     "if possible" / "ho to accha" → a wish
              "not sure" / "shayad" → unclear        a question the client asked → unclear
              vague words (modern, jaldi, sasta)     "actually…" → replaces what came before
         ─► later messages replace earlier answers to the same decision
         ─► contradiction checks
         ─► 12-decision checklist for the project type → what is missing
         ─► questions in the client's language
```

The AI reads; code decides. The AI can suggest a point but cannot confirm it. Its quote has to be found in the message, and the same "no", wish and correction rules apply to its points as to the rules' own. What is missing always comes from the checklist, never from the model.

**Code map**

| Path | What it does |
| --- | --- |
| `src/lib/engine/review.ts` | Reviews a whole conversation (`reviewThread`) |
| `src/lib/engine/facts.ts` | Facts by rules, money and date parsing |
| `src/lib/engine/lexicon.ts` | Word lists: no, wishes, unsure, vague (English, Hinglish, Hindi) |
| `src/lib/engine/match.ts` | Phrase matching that forgives Hinglish spelling, keeping exact positions |
| `src/lib/engine/segment.ts` | Masking, speakers in a chat, sentences, clauses, language |
| `src/lib/engine/questions.ts` | Questions in three languages |
| `src/lib/engine/finalise.ts` | The freelancer's corrections, slot states, what changed between versions |
| `src/lib/engine/llm.ts`, `run.ts` | AI client (any OpenAI-compatible API) and the fallback order |
| `src/lib/answerLink.ts`, `briefLink.ts`, `linkCodec.ts` | Answer link, brief link and sign-off code, packed into the link itself |
| `src/lib/inbox.ts` | Encryption in the browser, and the mailbox the client's answers and sign-off go to |
| `src/lib/media.ts`, `src/components/MediaInput.tsx` | Screenshot text to chat lines, voice notes cut into pieces, recording |
| `src/app/api/analyze/route.ts` | The review: validation, rate limit, provider choice |
| `src/app/api/read/` | Screenshots and voice notes, sent to Sarvam and not kept |
| `src/app/api/inbox/`, `saved/`, `receipt/` | Encrypted mailboxes, copies for another device, sign-off receipts |
| `src/lib/server/` | Store (Upstash Redis, or memory for tests), rate limits, health numbers, status checks |
| `src/app/answer/`, `brief/`, `receipt/`, `accuracy/`, `status/` | The client's pages, the receipt, the accuracy page and the status page |
| `eval/` | Labelled cases, scorer, recorded AI answers, stress test |

The engine has no server-only code, so the browser runs it too. Marking a point as clear, or reopening a saved review, works out the result again on the spot.

**AI providers.** The shared AI is Sarvam AI (`sarvam-105b`, trained for Indian languages), then Groq (`openai/gpt-oss-120b`, then two other Groq models) if Sarvam is busy, down or returns an answer that can't be read. Both were tested on all 50 messages; Sarvam came first on speed and matched Groq on accuracy (see below). Anyone can add their own key for Groq, Gemini, Sarvam or any OpenAI-compatible service under **AI** in the header. The key stays in their browser and is sent only with their own reviews.

## Accuracy

There are 50 client-style messages, each labelled by hand: English, Hinglish, Hindi, chats, emails, self-corrections, contradictions, replies and answer-link replies. 30 were used while building. The other 20 were locked (`eval/LOCK`, a SHA-256 of the file) before the new engine was written, and the scorer refuses to run if they change.

| | Locked 20 | Build 30 | Wrongly confirmed |
| --- | --- | --- | --- |
| Round 2 engine, rules only | 67.5% | 73.3% | 13 |
| BriefReady now, rules only | 98.4% | 100% | 0 |
| BriefReady now, with Sarvam | 99.2% | 100% | 0 |
| BriefReady now, with Groq | 98.8% | 99.8% | 0 |
| Sarvam on its own | 84.3% | 79.7% | 8 |
| Groq on its own | 84.3% | 84.2% | 8 |

Speed, sending the first message of all 50 cases to each AI about every two seconds (`npm run eval:latency`):

| | Answered | Median | 9 in 10 under |
| --- | --- | --- | --- |
| Sarvam `sarvam-105b` | 50 of 50 | 0.6 s | 1.0 s |
| Groq `openai/gpt-oss-120b` (free tier) | 48 of 50 (2 rate-limited) | 7.3 s | 8.2 s |

In an earlier run Sarvam returned 3 answers that weren't valid JSON. These now move on to Groq instead of falling back to rules.

Each row is the percent of checks passed: 255 on the locked set, 438 on the build set. A check is "this quote is confirmed", "this is a wish", "budget is still missing", and so on. "Wrongly confirmed" counts points shown as confirmed that the client said no to, wished for, or replaced. Each AI's answers were recorded once and are replayed, so anyone gets the same numbers without a key.

Honest limits:
- The messages were written by me in the style of real ones, and real clients are messier.
- Three bugs in how AI answers are combined were fixed after I looked at locked-set results.
- Some kinds have only a few locked cases; the Accuracy page shows the count next to each number.

## Testing

```bash
npm test               # 514 tests: every Round 2 bug, masking, quotes, chats, rules, replies, screenshots, voice cutting, sealed links, and checks run on all 50 eval messages
npm run build && npm run e2e   # 15 browser tests in Chrome: review, reply, answers sent from the link, named sign-off and receipt, another device, screenshot, status, phone size
npm run e2e:live       # the same browser tests against the live site
npm run eval:all       # every engine on both sets → eval/results/summary.json
npm run eval:check     # CI gate: fails if a score drops below its floor or anything is wrongly confirmed
npm run eval:stress    # edge cases (empty, emoji, 6,000 characters, broken answer lines …): must never throw or misplace a quote
npm run eval -- --verbose --split=dev   # one set, showing every failed check
npm run eval:live -- --model=sarvam-105b   # ask an AI again and record its answers (needs its key)
npm run eval:latency   # time both AIs on all 50 messages
```

GitHub Actions runs typecheck, lint, the unit tests, the eval gate, the stress test, a build and the browser tests on every push. On top of these, these checks were done by hand in the browser:

- empty, 2-character and 6,100-character messages;
- emoji only, or a phone number only;
- a triple click on Review (it sends one request);
- refresh on the results page (the home page offers to continue) and in the middle of a review (the typed text is kept);
- the same reply pasted twice, a reply that answers nothing, undoing a reply;
- no network, and an invalid API key (falls back to rules);
- a tampered answer link;
- phone width (375 px);
- keyboard only: the whole journey, with a visible focus ring, and focus moves to the results after a review;
- an automated accessibility check (axe-core, WCAG 2.1 AA rules) on the home page, review, brief, questions, AI settings, answer page (Hindi and a broken link) and accuracy page: 0 issues after fixing two (low-contrast labels and a missing page heading);
- a fresh clone: `npm ci`, the tests, the accuracy gate and a build all pass from the README alone.

## Run it locally

Needs Node.js 20 or newer.

```bash
git clone https://github.com/vaibhavdes/briefready.git
cd briefready
npm install
cp .env.example .env.local   # optional: a Sarvam or Groq key turns on the AI review
npm run dev
```

Open http://localhost:3000. Without any key it runs the rules-only review. In development the mailbox and copies use memory, so the whole flow works without Upstash.

## What changed after Round 2

The three improvements promised in Round 2:

1. **Client reply loop.** Paste the client's reply; the review covers the whole conversation. Answered points move to Confirmed with the reply as proof. The brief gets a new version with a note of what changed, and only the open questions remain. The answer link makes replies easy to read back. A vague answer ("whatever you think", "aap dekh lo") never confirms anything.
2. **Hinglish and Hindi.** Word lists in both, spelling variants, Hindi word order for "no" ("nahi chahiye"), Indian money and dates, Devanagari, and questions written back in the client's language. Quotes are still checked word for word. "Kal tak", "20 hazaar tak" and "nahi chahiye" are read the same in a WhatsApp export as in a typed message.
3. **Measured accuracy.** 50 labelled messages, a scorer, a locked test set, the Round 2 engine and the AI alone as baselines, recorded AI answers, a CI gate, and the Accuracy page. Contradictions such as "simple" with a long feature list, or one month for an app with payments, are now caught without AI. 514 unit tests and 15 browser tests of the whole flow run on every push, including checks on all 50 messages: every quote is exact, and every number in the brief was written by the client. The status page measures the live site the same way: every part checked, and real use counted.

Within these three:
- the reply loop now takes replies as screenshots and voice notes, brings the client's answers and sign-off straight back, and records the sign-off with a receipt;
- Hindi and Hinglish voice notes are written down by Sarvam, and Hindi readings were fixed ("हमारे पास logo है", "हो तो अच्छा", "January के अंत तक");
- readings that the accuracy checks found weak are fixed and tested: jokes ("5k mein ho jayega 😂"), two figures in one message, "ok" to your own question in a chat, and trade-off answers ("Some features later").

The five things our Round 2 submission said didn't work yet:

| Round 2 gap | Now |
| --- | --- |
| Contradictions only caught with AI on | Caught by rules: 100% of contradiction checks with no AI |
| English only | English, Hinglish and Hindi, with questions in the client's language |
| The shared key handles few reviews a minute | Sarvam first, Groq as fallback, repeated reviews cached, rules if both are busy |
| Only Groq tested live | Sarvam and Groq both run live on all 50 messages, accuracy and speed measured |
| No share link | Answer link for the client's replies; read-only brief link and printable page |

Also new:
- "not wanted", wishes, self-corrections and the client's own questions;
- your own chat lines set aside, AI-instruction lines ignored, signature names hidden;
- AI points filed as the job's size or deadline need a number or a time word;
- feature follow-ups, and client sign-off with a check code;
- send questions straight to WhatsApp; links about half as long;
- reliability: double-submit protection, typed text kept through a refresh, a vague reply can't reopen a settled decision, repeated reviews cached, a saved review reopened only on request;
- accessibility fixes found by axe, and focus handling for keyboard users.

## Known limits

- Rules know common Indian and English ways of writing. An unusual wording may be missed in rules-only mode.
- Hindi is supported in Devanagari and Latin letters. Marathi and other languages are not yet.
- Screenshots and voice notes are read by Sarvam AI and can get a word or an emoji wrong, which is why the text is shown for checking first. Sarvam may keep the file while it works on it; BriefReady doesn't keep it. A chat screenshot is split by side, so a group chat needs checking who said what.
- The shared AI allows 8 reviews a minute per visitor, counted in server memory. Beyond that, the review is rules only, or uses your own key.

## Roadmap

- **Next:** a rough effort range from the settled decisions ("these 3 answers decide between 4 and 11 days"), and a check of the freelancer's own reply for vague promises.
- **Then:** Marathi and Tamil word lists. The eval grows with real anonymised messages, with a second person labelling to measure agreement.
- **Later:** optional accounts to keep several clients' threads, and an API for freelance platforms to check a brief before a job starts.

## Tech

Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, Zod, chrono-node, Vitest, Playwright, GitHub Actions. Deployed on Vercel, with Upstash Redis for the encrypted mailboxes, short links, copies and health numbers (optional: without it, links are long and answers go back by copy and paste). Sarvam AI for reviews, screenshots and voice notes; Groq as the fallback for reviews.

AI tools used while building: Claude (Anthropic) helped write code, tests and docs. The app itself uses Sarvam AI first and Groq as the fallback.
