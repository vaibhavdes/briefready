# BriefReady

Clients rarely send a brief. They send "need a nice website, simple one, before Diwali if possible". BriefReady takes that message and shows what was actually agreed, what is vague and what was never mentioned, then gives you an editable brief and the questions to send back.

Built by Vaibhav Kurkute (team FreshFly) for CodeElitePune 2026, Round 2.

**Live:** https://briefready-roan.vercel.app

## How to use it

1. Paste the client's message (WhatsApp, email, call notes), or pick one of the sample messages.
2. **Review.** Every point lands in Confirmed, Unclear or Missing. Each one quotes the client's own words, and the quote is highlighted in the original message. The grid of 12 decisions shows at a glance what is settled; click a decision to see the evidence for it. If you disagree, mark a point unclear or clear enough, or remove it.
3. **Brief.** A draft built only from confirmed points. Every field is editable and tagged *Client said*, *You added* or *To be confirmed*, so your guesses never pass for something the client said. Copy it as Markdown or plain text.
4. **Questions.** Ranked by what each answer unblocks: starting work, then price, then timeline. Untick or reword any of them, then copy them as a chat message or an email.

No login, nothing stored on a server. The last review stays in your browser.

## How it works

```
message ─► hide phone numbers and emails
        ─► rules scan: vague words, amounts, dates, page counts, platforms
        ─► AI reads the message and returns points as JSON, each with a quote
        ─► checker: every quote must exist in the message word for word, or the point is dropped
                    a vague or soft word inside a "confirmed" point makes it unclear
        ─► checklist for the project type decides what is missing
        ─► brief and ranked questions
```

The AI is used for reading, not for deciding. Three things are done in code so that they can be trusted:

- **Quotes are checked.** A point whose quote is not in the message never shows up as Confirmed. It is listed separately as "left out", so you can see what the model tried to claim.
- **Vague wording overrules the model.** The word list covers subjective ("nice", "premium"), unmeasurable ("simple", "fast"), optional ("if possible", "maybe later"), open-ended ("etc"), comparisons ("like Zomato"), and soft budgets and deadlines. If the model calls "before Diwali if possible" a confirmed deadline, the checker moves it to Unclear and says why.
- **Missing comes from a checklist, not from the model.** Each project type (website, app, online store, branding, content) has 12 decisions a freelancer needs before quoting: goal, deliverable, size, features, content, budget, deadline, revisions, what counts as done, and so on. Models tend to notice one gap and miss the rest; a checklist doesn't.

If there is no AI key, or the AI fails or hits its limit, the same rules, checker and checklists still run and the page says it is a rules-only review.

## AI settings

The **AI** button in the header lets anyone pick a provider and model and paste their own key. The key is saved only in that browser and sent only to our server route, which passes it to the provider.

- **Groq** (default). Free key at console.groq.com. Default model `openai/gpt-oss-120b`, chosen after testing the three chat models on the sample messages: it gave good results at about 1,500 tokens a review and didn't hit the free tier's per-minute limits. If a model is rate-limited, the server tries the next Groq model before giving up.
- **Google Gemini**, through its OpenAI-compatible endpoint.
- **Other**: any OpenAI-compatible `/chat/completions` service (Adaption, OpenRouter, …). Base URL must be public https.

"Test key and list models" asks the provider which models the key can use, so the list doesn't go stale.

## Run it locally

```bash
npm install
cp .env.example .env.local   # optional: add a Groq key to enable the shared AI review
npm run dev
```

Open http://localhost:3000. Tests: `npm test`.

## Tech

Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, Zod for validating requests and AI replies, chrono-node for dates, Vitest. Deployed on Vercel. No database.

| Folder | What's in it |
|---|---|
| `src/lib/vague.ts` | Vague-word list and scanner |
| `src/lib/rules.ts` | Rules for amounts, dates, pages, platforms, deliverables |
| `src/lib/ai.ts` | Prompt and call to the provider, with JSON parsing and retries |
| `src/lib/review.ts` | Quote checking, downgrades, missing decisions, question ranking |
| `src/lib/checklists.ts` | The 12 decisions per project type and their questions |
| `src/lib/brief.ts` | Brief building and Markdown, text, chat and email output |
| `src/app/api/` | `analyze` (the review) and `models` (lists a key's models) |
| `src/components/` | The interface |

## Limits

- The shared key's limit (8 reviews a minute per visitor) is kept in server memory, so it resets when the server restarts.
- English only for now. Hinglish is planned for Round 3.
- The vague-word list is hand-made. Unusual phrasing can slip past it; the AI usually catches those.

## Next (Round 3)

1. **Client reply loop.** Paste the client's answer; the points it settles move to Confirmed, quoting the reply.
2. **Hinglish and mixed-language messages**, e.g. "website chahiye, budget 20k tak, Diwali se pehle".
3. **Reliability.** A labelled set of 50 real-style messages with automatic scoring, and a smarter rules-only review.
