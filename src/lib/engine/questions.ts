/**
 * Question ranking (plan 9.7):
 * priority = Impact * Blocker * ResolutionGain / AnswerEffort; merge per decision; at most 7.
 * Gap cards (plan 7.2 B): vague phrases with possible readings, labelled NOT facts.
 */
import { MESSAGE_TEXT, translateQuestion, type QLang, type QuestionSpec, type Translations } from "./i18n";
import { VAGUE } from "./lexicon";
import { vagueHits } from "./rules";
import { DECISION_BY_KEY } from "./schema";
import type { DecisionView, GapCard, Message, Question, Requirement } from "./types";

const OWNER_KEYS = ["content.text.owner", "content.images.owner", "content.logo.owner"];

function quoteOf(d: DecisionView, reqs: Requirement[]): string | null {
  const r = reqs.find((x) => d.records.includes(x.id) && x.vagueTerm);
  return r?.vagueTerm ?? null;
}

export function buildQuestions(decisions: DecisionView[], reqs: Requirement[]): Question[] {
  const open = decisions.filter((d) => d.applicability === "applicable" && !d.settled);
  const qs: Question[] = [];

  const owners = open.filter((d) => OWNER_KEYS.includes(d.key));
  for (const d of open) {
    if (OWNER_KEYS.includes(d.key)) continue;
    // the client already said what changed: the freelancer applies it in one click, nothing to ask
    if (d.reason === "update") continue;
    const def = DECISION_BY_KEY[d.key];
    if (!def) continue;
    const vague = quoteOf(d, reqs);
    let text = def.question;
    let options = def.options;
    // the same question in Hindi / Marathi / Tamil (the client's own words stay quoted as written)
    let spec: QuestionSpec = { kind: "default", key: d.key };
    if (d.key === "deadline" && vague) {
      text = `You mentioned "${vague}" — what date must it be live, and is that date fixed?`;
      spec = { kind: "deadline_vague", key: d.key, term: vague };
    } else if (d.key === "deadline" && d.reason === "preference") {
      text = "Is that timing a fixed deadline, or a preference? What is the latest acceptable date?";
      spec = { kind: "deadline_pref", key: d.key };
    } else if (d.key === "budget" && vague) {
      text = `You mentioned the budget is "${vague}" — what range works for you?`;
      spec = { kind: "budget_vague", key: d.key, term: vague };
    } else if (d.key === "design.style" && vague) {
      text = `"${vague}" can mean many things — please share 2-3 websites or Instagram pages whose look you like.`;
      spec = { kind: "style_vague", key: d.key, term: vague };
    } else if (d.key === "features" && vague) {
      text = `You said "${vague}" — which features are must-haves?`;
      spec = { kind: "features_vague", key: d.key, term: vague };
    } else if (d.key === "pages.list" && d.note) {
      const named = d.note.match(/Named so far: (.*)\. Is/);
      if (named) {
        text = `Pages: only ${named[1].replace(/, ([^,]*)$/, " and $1")}, or also others?`;
        const have = named[1].toLowerCase();
        const add = ["Home", "About", "Gallery", "Contact"].filter((p) => !have.includes(p.toLowerCase())).slice(0, 3);
        options = ["Only these", ...add.map((p) => `Add ${p}`), "Other"];
        spec = { kind: "pages_named", key: d.key, pages: named[1].split(/,\s*/), add };
      } else text = `${d.note} Which pages exactly?`;
    } else if (d.key === "transactions" && d.note) {
      const stated = d.note.replace(/^Stated: /, "").replace(/\. The rest is open\.$/, "");
      text = `You mentioned: ${stated}. Is that everything customers should do online, or also anything else (ordering / online payment / bookings)?`;
      options = ["That's all", "Add online payment", "Add bookings", "Add ordering"];
    }
    if (d.reason === "conflict") {
      text = `There are two different answers for ${def.label.toLowerCase()} — which one is final? ${def.question}`;
      spec = { kind: "conflict", key: d.key };
    }
    const impact = def.weight;
    const blocker = def.group ? 1.5 : 1;
    const gain = 1 + (def.dependents?.length ?? 0);
    const effort = def.answerEffort;
    qs.push({
      id: `q-${d.key}`,
      decisionKeys: [d.key],
      text,
      options,
      priority: +((impact * blocker * gain) / effort).toFixed(2),
      why: `${d.status === "missing" ? "Not mentioned" : d.status === "not_analysed" ? "Not analysed" : "Unclear"}; weight ${impact}${def.group ? ", critical" : ""}${gain > 1 ? `, settles ${gain - 1} follow-up decisions` : ""}.`,
      tr: translateQuestion(spec),
    });
  }
  if (owners.length) {
    const what = owners.map((o) => (o.key.includes("text") ? "text" : o.key.includes("images") ? "photos" : "logo"));
    qs.push({
      id: "q-content",
      decisionKeys: owners.map((o) => o.key),
      text: `Who will provide the ${what.join(", ").replace(/, ([^,]*)$/, " and $1")}?`,
      options: ["You", "Me (extra cost)", "Mix"],
      priority: +((owners.reduce((s, o) => s + o.weight, 0) * 1.5) / 1).toFixed(2),
      why: "Content ownership is a critical group; merged into one question.",
      tr: translateQuestion({ kind: "content", keys: owners.map((o) => o.key), parts: what as ("text" | "photos" | "logo")[] }),
    });
  }
  qs.sort((a, b) => b.priority - a.priority);
  // at most seven; fewer when the rest add little
  const top = qs.slice(0, 7).filter((q, i) => i < 3 || q.priority >= 2);
  return top;
}

export function buildGaps(msgs: Message[]): GapCard[] {
  const out: GapCard[] = [];
  const seen = new Set<string>();
  for (const m of msgs) {
    for (const h of vagueHits(m)) {
      const k = `${h.category}:${h.term.toLowerCase()}`;
      if (seen.has(k)) continue;
      seen.add(k);
      if (h.category === "comparison") {
        out.push({
          term: h.term,
          category: "comparison",
          span: h.span,
          readings: ["copy the look", "copy specific features", "copy the whole platform"],
          question: `"${h.term}": the look, specific features, or both?`,
        });
      } else {
        out.push({ term: h.term, category: h.category, span: h.span, readings: VAGUE[h.category].readings, question: VAGUE[h.category].question });
      }
    }
  }
  return out;
}

/** The text of a question in the chosen language; questions with no translation stay in English. */
export function inLang(q: { text: string; options: string[]; tr?: Translations }, lang: QLang): { text: string; options: string[]; translated: boolean } {
  if (lang === "en") return { text: q.text, options: q.options, translated: true };
  const t = q.tr?.[lang];
  return t ? { ...t, translated: true } : { text: q.text, options: q.options, translated: false };
}

export function questionsAsText(qs: { text: string; options: string[]; tr?: Translations }[], style: "whatsapp" | "email", lang: QLang = "en"): string {
  const T = MESSAGE_TEXT[lang];
  const list = qs.map((q) => inLang(q, lang)).filter((q) => q.text.trim());
  if (style === "whatsapp") {
    // WhatsApp formatting: *bold* question, _italic_ options on their own line
    const lines = list.flatMap((q, i) => [`*${i + 1}.* ${q.text}`, ...(q.options.length ? [`    _${q.options.join(" / ")}_`] : []), ""]);
    return [T.waIntro, "", ...lines, T.waOutro].join("\n");
  }
  const lines = list.flatMap((q, i) => [`${i + 1}. ${q.text}`, ...(q.options.length ? [`   ${T.options}: ${q.options.join(" / ")}`] : [])]);
  return [T.hi, "", T.emailIntro, "", ...lines, "", T.emailOutro, "", T.signoff].join("\n");
}
