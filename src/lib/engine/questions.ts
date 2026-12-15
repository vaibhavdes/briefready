// Questions for the client, in the client's own language. Fixed templates,
// not AI text, so every question says exactly what it means and can be
// checked. Order: contradictions, then what blocks a quote, then the rest.

import { checklist } from "../checklists";
import type { Group, ProjectType, SlotId } from "../types";
import type { Conflict, Lang, Point, ThreadQuestion, ThreadReview } from "./types";

type T = { text: string; options: string[] };
type Templates = Partial<Record<SlotId, T>> & { typed?: Partial<Record<ProjectType, Partial<Record<SlotId, T>>>> };

const HINGLISH: Templates = {
  goal: { text: "Iska main goal kya hai? Isse aapko kya result chahiye?", options: ["Zyada enquiries", "Online selling", "Apna kaam dikhana", "Kuch aur"] },
  audience: { text: "Yeh mainly kis ke liye hai? Aapke customers kaun hain?", options: [] },
  deliverable: { text: "Ek baar confirm kar dijiye: exactly kya banana hai?", options: [] },
  scope: { text: "Kitne pages chahiye?", options: ["1 page", "3–5 pages", "6–10 pages", "10 se zyada"] },
  features: { text: "Kaunse features pakka chahiye?", options: [] },
  content: { text: "Text aur photos kaun dega?", options: ["Main dunga", "Aap bana do", "Dono milke"] },
  style: { text: "2–3 designs ya websites bhejiye jo aapko pasand hain (aur ek jo pasand nahi).", options: [] },
  deadline: { text: "Kis date tak ready chahiye?", options: [] },
  budget: { text: "Budget roughly kitna socha hai?", options: ["10k se kam", "10k–25k", "25k–50k", "50k se zyada"] },
  platform: { text: "Domain aur hosting hai, ya main le lun?", options: ["Hai", "Aap le lo", "Pata nahi"] },
  revisions: { text: "Kitne rounds of changes expect kar rahe hain?", options: ["1 round", "2 rounds", "3 rounds"] },
  acceptance: { text: "Kab maanenge ki kaam complete ho gaya?", options: [] },
  typed: {
    app: {
      scope: { text: "App kaun use karega, aur roughly kitni screens?", options: [] },
      platform: { text: "Kaunse phones pe chalna chahiye?", options: ["Sirf Android", "Sirf iPhone", "Dono"] },
    },
    store: {
      scope: { text: "Launch pe kitne products honge?", options: ["20 se kam", "20–100", "100 se zyada"] },
      platform: { text: "Payment aur delivery kaise hogi?", options: ["UPI / online", "Cash on delivery", "Dono"] },
    },
    branding: {
      scope: { text: "Kya kya chahiye? Sirf logo, ya cards aur baaki bhi?", options: [] },
      features: { text: "Brand zyada kahan use hoga?", options: ["Online / social media", "Print", "Board / signage", "Sab jagah"] },
      platform: { text: "Final files kis format mein chahiye?", options: ["PNG / JPG", "Vector (SVG / PDF)", "Saari source files"] },
    },
    content: {
      scope: { text: "Kitne pieces chahiye, aur har ek kitna lamba?", options: [] },
      platform: { text: "Yeh kahan publish hoga?", options: ["Website / blog", "Instagram", "LinkedIn", "Kahin aur"] },
      content: { text: "Material kaun dega, aur final approve kaun karega?", options: [] },
    },
  },
};

const HINDI: Templates = {
  goal: { text: "इसका मुख्य मकसद क्या है? इससे आपको क्या नतीजा चाहिए?", options: ["ज़्यादा पूछताछ", "ऑनलाइन बिक्री", "अपना काम दिखाना", "कुछ और"] },
  audience: { text: "यह मुख्य रूप से किसके लिए है? आपके ग्राहक कौन हैं?", options: [] },
  deliverable: { text: "एक बार पक्का कर दीजिए: ठीक-ठीक क्या बनाना है?", options: [] },
  scope: { text: "कितने पेज चाहिए?", options: ["1 पेज", "3–5 पेज", "6–10 पेज", "10 से ज़्यादा"] },
  features: { text: "कौन से फ़ीचर पक्के चाहिए?", options: [] },
  content: { text: "टेक्स्ट और फ़ोटो कौन देगा?", options: ["मैं दूँगा", "आप बना दीजिए", "दोनों मिलकर"] },
  style: { text: "2–3 डिज़ाइन या वेबसाइट भेजिए जो आपको पसंद हैं (और एक जो पसंद नहीं)।", options: [] },
  deadline: { text: "किस तारीख तक तैयार चाहिए?", options: [] },
  budget: { text: "बजट लगभग कितना सोचा है?", options: ["10 हज़ार से कम", "10–25 हज़ार", "25–50 हज़ार", "50 हज़ार से ज़्यादा"] },
  platform: { text: "डोमेन और होस्टिंग है, या मैं ले लूँ?", options: ["है", "आप ले लीजिए", "पता नहीं"] },
  revisions: { text: "कितनी बार बदलाव की उम्मीद है?", options: ["1 बार", "2 बार", "3 बार"] },
  acceptance: { text: "काम कब पूरा माना जाएगा?", options: [] },
  typed: {
    app: {
      scope: { text: "ऐप कौन इस्तेमाल करेगा, और लगभग कितनी स्क्रीन?", options: [] },
      platform: { text: "किन फ़ोन पर चलना चाहिए?", options: ["सिर्फ़ एंड्रॉइड", "सिर्फ़ आईफ़ोन", "दोनों"] },
    },
    store: {
      scope: { text: "शुरुआत में कितने प्रोडक्ट होंगे?", options: ["20 से कम", "20–100", "100 से ज़्यादा"] },
      platform: { text: "पेमेंट और डिलीवरी कैसे होगी?", options: ["UPI / ऑनलाइन", "कैश ऑन डिलीवरी", "दोनों"] },
    },
    branding: { scope: { text: "क्या-क्या चाहिए? सिर्फ़ लोगो, या कार्ड और बाकी भी?", options: [] } },
    content: { platform: { text: "यह कहाँ पब्लिश होगा?", options: ["वेबसाइट / ब्लॉग", "इंस्टाग्राम", "लिंक्डइन", "कहीं और"] } },
  },
};

type RiskAsk = Record<"changes" | "payment" | "support", T>;
const riskOf = (slot: SlotId | null) => (slot === "revisions" ? "changes" : slot === "acceptance" ? "support" : "payment");
const RISK_ASK: Record<Lang, (q: string) => RiskAsk> = {
  en: (q) => ({
    changes: { text: `You wrote "${q}". Can we agree on a set number of revision rounds, with extra rounds charged separately?`, options: ["2 revision rounds", "3 revision rounds", "Let's discuss"] },
    payment: { text: `You wrote "${q}". I usually take part of the payment before starting. Would this split work for you?`, options: ["50% advance, 50% at launch", "30% advance, 40% midway, 30% at launch", "Let's discuss"] },
    support: { text: `You wrote "${q}". How long should free support last after launch? After that, a monthly plan can cover it.`, options: ["1 month free support", "3 months free support", "Let's discuss"] },
  }),
  hinglish: (q) => ({
    changes: { text: `Aapne "${q}" likha. Kya revisions ke rounds fix kar sakte hain, jaise 2 ya 3, aur extra rounds ka alag charge?`, options: ["2 revision rounds", "3 revision rounds", "Baat karke decide karenge"] },
    payment: { text: `Aapne "${q}" likha. Kaam shuru karne se pehle kuch advance chahiye hota hai. Kya yeh split theek rahega?`, options: ["50% advance, 50% launch pe", "30% advance, 40% beech mein, 30% launch pe", "Baat karke decide karenge"] },
    support: { text: `Aapne "${q}" likha. Launch ke baad free support kitne time tak chahiye? Uske baad monthly plan rakh sakte hain.`, options: ["1 mahina free support", "3 mahine free support", "Baat karke decide karenge"] },
  }),
  hi: (q) => ({
    changes: { text: `आपने "${q}" लिखा। क्या बदलाव के राउंड तय कर सकते हैं, जैसे 2 या 3, और उससे ज़्यादा का अलग चार्ज?`, options: ["2 रिविज़न राउंड", "3 रिविज़न राउंड", "बात करके तय करेंगे"] },
    payment: { text: `आपने "${q}" लिखा। काम शुरू करने से पहले कुछ एडवांस चाहिए होता है। क्या यह बँटवारा ठीक रहेगा?`, options: ["50% एडवांस, 50% लॉन्च पर", "30% एडवांस, 40% बीच में, 30% लॉन्च पर", "बात करके तय करेंगे"] },
    support: { text: `आपने "${q}" लिखा। लॉन्च के बाद फ़्री सपोर्ट कितने समय तक चाहिए? उसके बाद मासिक प्लान रख सकते हैं।`, options: ["1 महीना फ़्री सपोर्ट", "3 महीने फ़्री सपोर्ट", "बात करके तय करेंगे"] },
  }),
};

const CLARIFY: Record<Lang, Record<"vague" | "optional" | "asked" | "unsure" | "defer" | "softDate" | "risk", (q: string, slot: SlotId | null) => T>> = {
  en: {
    risk: (q, s) => RISK_ASK.en(q)[riskOf(s)],
    vague: () => ({ text: "", options: [] }), // English uses the checklist's own wording
    optional: (q) => ({ text: `You mentioned "${q}". Should that be part of this job, or later?`, options: ["Part of this job", "Later"] }),
    asked: (q) => ({ text: `You asked "${q}" Shall I include it, or leave it out?`, options: ["Include it", "Leave it out"] }),
    unsure: (q) => ({ text: `You said "${q}". Shall I include it, or leave it out for now?`, options: ["Include it", "Leave it out"] }),
    defer: (q) => ({ text: `You said "${q}". I'll suggest what I think works best with the quote. Is that okay?`, options: ["That's fine", "I have something in mind"] }),
    softDate: (q) => ({ text: `You said "${q}". Is that a firm deadline?`, options: ["Yes, firm", "No, flexible"] }),
  },
  hinglish: {
    risk: (q, s) => RISK_ASK.hinglish(q)[riskOf(s)],
    vague: (q, s) =>
      s === "style"
        ? { text: `"${q}" se aapka kya matlab hai? Koi example design bhej sakte hain?`, options: [] }
        : s === "deadline"
          ? { text: `Aapne "${q}" likha. Exact kis date tak chahiye?`, options: [] }
          : s === "budget"
            ? { text: `Aapne "${q}" likha. Roughly kitna budget hai?`, options: ["10k se kam", "10k–25k", "25k–50k", "50k se zyada"] }
            : s === "scope"
              ? { text: `"${q}" matlab kitna bada? Kitne pages ya items?`, options: [] }
              : { text: `Aapne "${q}" likha. Thoda clear karenge, exactly kya chahiye?`, options: [] },
    optional: (q) => ({ text: `"${q}" — yeh abhi ke kaam mein chahiye, ya baad mein?`, options: ["Abhi chahiye", "Baad mein"] }),
    asked: (q) => ({ text: `Aapne poocha "${q}" Ise include karun ya chhod dun?`, options: ["Include karo", "Chhod do"] }),
    unsure: (q) => ({ text: `"${q}" — ise include karun ya abhi chhod dun?`, options: ["Include karo", "Abhi chhod do"] }),
    defer: (q) => ({ text: `Aapne "${q}" kaha. Main quote ke saath apna suggestion bhej dunga, theek hai?`, options: ["Theek hai", "Mere mind mein kuch hai"] }),
    softDate: (q) => ({ text: `Aapne "${q}" likha. Kya yeh pakki deadline hai?`, options: ["Haan, pakki", "Nahi, thoda aage-peeche chalega"] }),
  },
  hi: {
    risk: (q, s) => RISK_ASK.hi(q)[riskOf(s)],
    vague: (q) => ({ text: `आपने "${q}" लिखा। थोड़ा साफ़ बताइए, ठीक-ठीक क्या चाहिए?`, options: [] }),
    optional: (q) => ({ text: `"${q}" — यह अभी के काम में चाहिए, या बाद में?`, options: ["अभी चाहिए", "बाद में"] }),
    asked: (q) => ({ text: `आपने पूछा "${q}" इसे शामिल करूँ या छोड़ दूँ?`, options: ["शामिल करें", "छोड़ दें"] }),
    unsure: (q) => ({ text: `"${q}" — इसे शामिल करूँ या अभी छोड़ दूँ?`, options: ["शामिल करें", "अभी छोड़ दें"] }),
    defer: (q) => ({ text: `आपने "${q}" कहा। मैं कोटेशन के साथ अपना सुझाव भेज दूँगा, ठीक है?`, options: ["ठीक है", "मेरे मन में कुछ है"] }),
    softDate: (q) => ({ text: `आपने "${q}" लिखा। क्या यह पक्की तारीख है?`, options: ["हाँ, पक्की", "नहीं, थोड़ा आगे-पीछे चलेगा"] }),
  },
};

const CONFLICT: Record<Lang, (c: Conflict) => T> = {
  en: (c) =>
    c.kind === "time"
      ? { text: `${c.text} Can the date move, or should some features come later?`, options: ["Move the date", "Some features later"] }
      : c.kind === "budget"
        ? { text: `${c.text} Can the budget go up, or should we cut the scope?`, options: ["Budget can go up", "Cut the scope"] }
        : c.kind === "count"
          ? { text: `${c.text} What should it be?`, options: [] }
          : { text: `${c.text} Which matters more?`, options: [c.a.quote, c.b.quote].map(short) },
  hinglish: (c) =>
    c.kind === "time"
      ? { text: `"${short(c.a.quote)}" mein ${short(c.b.quote)} jaisa kaam banana mushkil hai. Date aage ho sakti hai, ya kuch features baad mein?`, options: ["Date aage kar sakte hain", "Kuch features baad mein"] }
      : c.kind === "budget"
        ? { text: `"${short(c.a.quote)}" mein ${short(c.b.quote)} jaisa kaam aana mushkil hai. Budget badh sakta hai, ya kaam kam karein?`, options: ["Budget badh sakta hai", "Kaam kam karo"] }
        : c.kind === "count"
          ? { text: `Aapne "${short(c.a.quote)}" likha, par list mein zyada pages hain. Final kitne pages?`, options: [] }
          : { text: `Aapne "${short(c.a.quote)}" aur "${short(c.b.quote)}" dono likha. Inme se kya zyada zaroori hai?`, options: [c.a.quote, c.b.quote].map(short) },
  hi: (c) =>
    c.kind === "time"
      ? { text: `"${short(c.a.quote)}" में ${short(c.b.quote)} जैसा काम बनाना मुश्किल है। तारीख आगे हो सकती है, या कुछ फ़ीचर बाद में?`, options: ["तारीख आगे कर सकते हैं", "कुछ फ़ीचर बाद में"] }
      : c.kind === "budget"
        ? { text: `"${short(c.a.quote)}" में ${short(c.b.quote)} जैसा काम आना मुश्किल है। बजट बढ़ सकता है, या काम कम करें?`, options: ["बजट बढ़ सकता है", "काम कम करें"] }
        : c.kind === "count"
          ? { text: `आपने "${short(c.a.quote)}" लिखा, पर सूची में ज़्यादा पेज हैं। आख़िर में कितने पेज?`, options: [] }
          : { text: `आपने "${short(c.a.quote)}" और "${short(c.b.quote)}" दोनों लिखा। इनमें से क्या ज़्यादा ज़रूरी है?`, options: [c.a.quote, c.b.quote].map(short) },
};

const PRICE_FIRST: Record<Lang, string> = {
  en: "Happy to quote. So I can size it right, do you have a budget range in mind?",
  hinglish: "Rate main bata dunga. Bas idea ke liye, aapka budget range kya hai?",
  hi: "रेट मैं बता दूँगा। बस अंदाज़े के लिए, आपका बजट कितना है?",
};

function short(q: string) {
  return q.length > 40 ? `${q.slice(0, 38).trimEnd()}…` : q;
}

const RANK: Record<Group, number> = { start: 0, price: 1, timeline: 2, later: 3 };

// Follow-ups an experienced freelancer asks once a heavy feature is agreed, because each answer
// changes the price. Asked only for a confirmed feature, and dropped once any message answers it.
type FollowUp = { feature: RegExp; answered: RegExp; ask: Record<Lang, T> };
const FOLLOW_UPS: FollowUp[] = [
  {
    feature: /\b(?:online )?payments?\b|\bpay online\b|\bupi\b|\bcheckout\b|payment gateway|पेमेंट|भुगतान/i,
    answered: /razorpay|paytm|phonepe|cashfree|stripe|instamojo|ccavenue|paypal|gateway (?:fee|charge)|रेज़रपे/i,
    ask: {
      en: { text: "For online payments: which payment gateway should I set up, and who pays its fee (about 2% a payment)?", options: ["Razorpay", "Paytm", "You suggest one"] },
      hinglish: { text: "Online payment ke liye kaunsa payment gateway lagana hai, aur uski fee (har payment pe lagbhag 2%) kaun dega?", options: ["Razorpay", "Paytm", "Aap suggest karo"] },
      hi: { text: "ऑनलाइन पेमेंट के लिए कौन सा पेमेंट गेटवे लगाना है, और उसकी फ़ीस (हर पेमेंट पर लगभग 2%) कौन देगा?", options: ["Razorpay", "Paytm", "आप बताइए"] },
    },
  },
  {
    feature: /\blog ?in\b|\bsign ?up\b|\buser accounts?\b|\bmembers? area\b|लॉगिन/i,
    answered: /\botp\b|google (?:log ?in|sign)|email (?:and|&) password|with (?:email|phone)|roles?\b|admin (?:and|&)/i,
    ask: {
      en: { text: "How should people log in (phone OTP, email, Google), and are there different kinds of users, such as admin and customer?", options: ["Phone OTP", "Email", "Google"] },
      hinglish: { text: "Log in kaise karna hai (phone OTP, email, Google), aur kya alag-alag users honge, jaise admin aur customer?", options: ["Phone OTP", "Email", "Google"] },
      hi: { text: "लॉग इन कैसे करना है (फ़ोन OTP, ईमेल, Google), और क्या अलग-अलग तरह के यूज़र होंगे, जैसे एडमिन और ग्राहक?", options: ["फ़ोन OTP", "ईमेल", "Google"] },
    },
  },
  {
    feature: /\bbookings?\b|\bappointments?\b|बुकिंग|अपॉइंटमेंट/i,
    answered: /\bslots?\b|reminders?|google calendar|calendly/i,
    ask: {
      en: { text: "For bookings: who sets the available time slots, and should customers get a reminder?", options: ["WhatsApp reminder", "SMS or email", "No reminder"] },
      hinglish: { text: "Booking ke liye time slots kaun set karega, aur kya customer ko reminder jaana chahiye?", options: ["WhatsApp reminder", "SMS ya email", "Reminder nahi"] },
      hi: { text: "बुकिंग के लिए समय के स्लॉट कौन तय करेगा, और क्या ग्राहक को रिमाइंडर जाना चाहिए?", options: ["WhatsApp रिमाइंडर", "SMS या ईमेल", "रिमाइंडर नहीं"] },
    },
  },
  {
    feature: /\btrack(?:ing)?\b|ट्रैक/i,
    answered: /live (?:map|location)|\bgps\b|status updates?/i,
    ask: {
      en: { text: "For tracking: should it show live location on a map, or just status updates (packed, out for delivery, delivered)?", options: ["Live map", "Status updates only"] },
      hinglish: { text: "Tracking mein map pe live location chahiye, ya sirf status updates (packed, out for delivery, delivered)?", options: ["Live map", "Sirf status updates"] },
      hi: { text: "ट्रैकिंग में नक्शे पर लाइव लोकेशन चाहिए, या सिर्फ़ स्टेटस (पैक हुआ, रास्ते में, पहुँच गया)?", options: ["लाइव नक्शा", "सिर्फ़ स्टेटस"] },
    },
  },
  {
    feature: /\bupload|\bdocuments?\b|अपलोड/i,
    answered: /\bpdf\b|\bjpe?g\b|\bmb\b|file (?:size|types?)/i,
    ask: {
      en: { text: "For uploads: which file types and sizes, and who should be able to see the files?", options: [] },
      hinglish: { text: "Upload ke liye kaunsi files (PDF, photo) aur kitni size, aur files kaun dekh payega?", options: [] },
      hi: { text: "अपलोड के लिए कौन सी फ़ाइलें (PDF, फ़ोटो) और कितने साइज़ की, और फ़ाइलें कौन देख पाएगा?", options: [] },
    },
  },
];

export function buildThreadQuestions(
  r: Pick<ThreadReview, "points" | "conflicts" | "slots" | "projectType" | "asksPrice"> & { messages?: { text: string }[] },
  lang: Lang,
): ThreadQuestion[] {
  const defs = checklist(r.projectType);
  const groupOf = (s: SlotId | null): Group => defs.find((d) => d.id === s)?.group ?? "start";
  const tmpl = lang === "hinglish" ? HINGLISH : lang === "hi" ? HINDI : null;
  const ask = (s: SlotId): T => {
    const def = defs.find((d) => d.id === s)!;
    if (!tmpl) return def.ask;
    return tmpl.typed?.[r.projectType]?.[s] ?? tmpl[s] ?? def.ask;
  };
  const out: (ThreadQuestion & { rank: number })[] = [];
  let n = 0;
  const push = (slot: SlotId | null, t: T, group: Group, bump: number) => {
    if (!t.text) return;
    out.push({ id: `q${++n}`, slot, text: t.text, options: t.options.slice(0, 4), group, lang, rank: RANK[group] * 10 + bump });
  };

  for (const c of r.conflicts) push(c.slot, CONFLICT[lang](c), "start", -5);

  const active = r.points.filter((p) => !p.replacedBy);
  const asked = new Set<string>();
  for (const p of active) {
    if (p.status !== "unclear" && p.status !== "optional") continue;
    // The client asked to talk it through: a call, not another written question.
    if (p.note === "to discuss") continue;
    const kind = kindOf(p);
    // "No advance" and "pay once it's live" are one question about payment.
    const key = kind === "risk" ? `risk:${riskOf(p.slot)}` : `${p.slot}:${p.quote}`;
    if (asked.has(key)) continue;
    asked.add(key);
    if (p.reason?.startsWith("Two options")) {
      const both = active.filter((x) => x.status === "unclear" && x.reason === p.reason).map((x) => x.quote);
      if (asked.has(`choice:${p.reason}`)) continue;
      asked.add(`choice:${p.reason}`);
      const [a, b] = both;
      const t: T =
        lang === "hinglish"
          ? { text: `Aapne "${a}" ya "${b}" likha. Kaunsa chahiye, ya main suggest karun?`, options: [a, b, "Aap suggest karo"] }
          : lang === "hi"
            ? { text: `आपने "${a}" या "${b}" लिखा। कौन सा चाहिए, या मैं सुझाऊँ?`, options: [a, b, "आप सुझाइए"] }
            : { text: `You mentioned "${a}" or "${b}". Which would you prefer, or shall I suggest one?`, options: [a, b, "You suggest"] };
      push(p.slot, t, groupOf(p.slot), 0);
      continue;
    }
    if (kind === "risk") {
      const same = active.filter((x) => x.note === "risk" && x.status === "unclear" && riskOf(x.slot) === riskOf(p.slot)).map((x) => x.quote);
      push(p.slot, CLARIFY[lang].risk([...new Set(same)].slice(0, 2).join(lang === "en" ? '" and "' : '", "'), p.slot), "start", 0);
      continue;
    }
    let t: T;
    if (kind === "vague" && lang === "en") {
      const def = p.slot ? defs.find((d) => d.id === p.slot) : null;
      // "simple": the client can still tap a size instead of typing one.
      const opts = def?.clarify.options.length ? def.clarify.options : p.slot === "scope" ? ask("scope").options : [];
      t = def ? { text: def.clarify.text.replace("{quote}", `"${p.quote}"`), options: opts } : { text: `You wrote "${p.quote}". Could you say a bit more about what you mean?`, options: [] };
      if (p.text.startsWith("Open-ended list")) t = { text: `You wrote "${p.quote}". Apart from what you listed, which other features do you need?`, options: [] };
    } else t = CLARIFY[lang][kind](p.quote, p.slot);
    push(p.slot, t, groupOf(p.slot), 0);
  }

  // One question per open decision is enough: drop missing-slot questions
  // for slots that already have a clarify question.
  const covered = new Set(out.map((q) => q.slot).filter(Boolean));
  for (const d of defs) {
    if (r.slots[d.id] !== "missing" || covered.has(d.id)) continue;
    const t = d.id === "budget" && r.asksPrice ? { ...ask("budget"), text: PRICE_FIRST[lang] } : ask(d.id);
    push(d.id, t, d.group, 1);
  }

  // The client's own words, minus our follow-up questions echoed back in an answer-link reply.
  let said = (r.messages ?? []).map((m) => m.text).join("\n");
  for (const f of FOLLOW_UPS) for (const l of ["en", "hinglish", "hi"] as const) said = said.split(f.ask[l].text).join(" ");
  for (const f of FOLLOW_UPS) {
    const agreed = active.some((p) => p.status === "confirmed" && (p.slot === "features" || p.category === "feature") && f.feature.test(p.quote));
    if (agreed && !f.answered.test(said)) push("features", f.ask[lang], "price", 5);
  }

  return out
    .map((q, i) => ({ q, i }))
    .sort((a, b) => a.q.rank - b.q.rank || a.i - b.i)
    .map(({ q }) => {
      const { rank: _rank, ...rest } = q;
      void _rank;
      return rest;
    });
}

function kindOf(p: Point): keyof (typeof CLARIFY)["en"] {
  if (p.status === "optional") return "optional";
  if (p.note === "client asked") return "asked";
  if (p.note === "risk") return "risk";
  if (p.text.startsWith("Left to you")) return "defer";
  if (p.text.startsWith("Not decided")) return "unsure";
  if (p.slot === "deadline" && p.reason?.startsWith("A soft date")) return "softDate";
  return "vague";
}

/** Every way we may have asked about a slot in one language, for reading answers back. */
export function askTexts(lang: "hinglish" | "hi", type: ProjectType, slot: SlotId): string[] {
  const tm = lang === "hinglish" ? HINGLISH : HINDI;
  return [tm.typed?.[type]?.[slot]?.text, tm[slot]?.text, PRICE_FIRST[lang]].filter((x): x is string => Boolean(x) && (x !== PRICE_FIRST[lang] || slot === "budget"));
}
