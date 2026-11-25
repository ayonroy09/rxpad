/**
 * Bengali transliteration for the doctor profile auto-fill.
 *
 * Degree and title abbreviations (MBBS, FCPS, …) are translated with a curated
 * dictionary because letter-by-letter transliteration produces gibberish for
 * them. Remaining words go through a phonetic map that keeps unknown Latin
 * text untouched, so nothing is ever silently corrupted.
 */

const DICTIONARY: Record<string, string> = {
  // Titles
  "dr.": "ডা.",
  dr: "ডা.",
  professor: "অধ্যাপক",
  assoc: "সহযোগী",
  associate: "সহযোগী",
  asst: "সহকারী",
  assistant: "সহকারী",
  consultant: "কনসালট্যান্ট",
  registrar: "রেজিস্ট্রার",
  surgeon: "সার্জন",
  physician: "চিকিৎসক",
  specialist: "বিশেষজ্ঞ",
  chamber: "চেম্বার",
  hospital: "হাসপাতাল",
  clinic: "ক্লিনিক",
  diagnostic: "ডায়াগনস্টিক",
  // Degrees
  mbbs: "এমবিবিএস",
  bds: "বিডিএস",
  fcps: "এফসিপিএস",
  frcs: "এফআরসিএস",
  fccm: "এফসিসিএম",
  mcps: "এমসিপিএস",
  md: "এমডি",
  ms: "এমএস",
  mch: "এমসিএইচ",
  dgo: "ডিজিও",
  dch: "ডিসিএইচ",
  ddv: "ডিডিভি",
  dlo: "ডিএলও",
  da: "ডিএ",
  dmu: "ডিএমইউ",
  ccd: "সিসিডি",
  phd: "পিএইচডি",
  mph: "এমপিএইচ",
  msc: "এমএসসি",
  pgt: "পিজিটি",
  fellowship: "ফেলোশিপ",
  fellow: "ফেলো",
  bcs: "বিসিএস",
  health: "স্বাস্থ্য",
  // Specialties
  medicine: "মেডিসিন",
  cardiology: "কার্ডিওলজি",
  nephrology: "নেফ্রোলজি",
  neurology: "নিউরোলজি",
  neurosurgery: "নিউরোসার্জারি",
  gastroenterology: "গ্যাস্ট্রোএন্টেরোলজি",
  endocrinology: "এন্ডোক্রাইনোলজি",
  pediatrics: "শিশু বিভাগ",
  paediatrics: "শিশু বিভাগ",
  gynecology: "গাইনি ও প্রসূতি",
  gynaecology: "গাইনি ও প্রসূতি",
  obstetrics: "প্রসূতি",
  ent: "নাক-কান-গলা",
  ophthalmology: "চক্ষু বিভাগ",
  dermatology: "চর্ম বিভাগ",
  venereology: "যৌন বিভাগ",
  orthopedics: "অর্থোপেডিকস",
  orthopaedics: "অর্থোপেডিকস",
  urology: "ইউরোলজি",
  psychiatry: "মানসিক রোগ",
  oncology: "ক্যান্সার",
  anesthesia: "অ্যানেস্থেসিয়া",
  radiology: "রেডিওলজি",
  pathology: "প্যাথলজি",
  pulmonology: "বক্ষব্যাধি",
  chest: "বক্ষব্যাধি",
  diabetes: "ডায়াবেটিস",
  hypertension: "উচ্চ রক্তচাপ",
};

const CONS_DIGRAPHS: Record<string, string> = {
  kh: "খ",
  gh: "ঘ",
  ch: "চ",
  jh: "ঝ",
  sh: "শ",
  ph: "ফ",
  dh: "ধ",
  th: "থ",
  bh: "ভ",
};

const VOWEL_DIGRAPHS: Record<string, string> = {
  ee: "ী",
  oo: "ু",
  oi: "ৈ",
  ou: "ৌ",
  ai: "াই",
  au: "াউ",
};

const CONSONANTS: Record<string, string> = {
  b: "ব",
  c: "ক",
  d: "দ",
  f: "ফ",
  g: "গ",
  h: "হ",
  j: "জ",
  k: "ক",
  l: "ল",
  m: "ম",
  n: "ন",
  p: "প",
  q: "ক",
  r: "র",
  s: "স",
  t: "ত",
  v: "ভ",
  w: "ও",
  x: "ক্স",
  y: "য",
  z: "জ",
};

const VOWEL_KAR: Record<string, string> = { a: "া", e: "ে", i: "ি", o: "ো", u: "ু" };
const VOWEL_FULL: Record<string, string> = { a: "আ", e: "এ", i: "ই", o: "ও", u: "উ" };

function translitWord(raw: string): string {
  const dict = DICTIONARY[raw.toLowerCase()];
  if (dict) return dict;
  const word = raw.toLowerCase();
  if (!/^[a-z]+$/.test(word)) return raw;
  let out = "";
  let rest = word;
  while (rest) {
    if (rest.startsWith("chh")) {
      out += "ছ";
      rest = rest.slice(3);
      continue;
    }
    const dig = rest.slice(0, 2);
    const one = rest[0];
    if (CONS_DIGRAPHS[dig]) {
      out += CONS_DIGRAPHS[dig];
      rest = rest.slice(2);
      continue;
    }
    if (VOWEL_DIGRAPHS[dig]) {
      out += out ? VOWEL_DIGRAPHS[dig] : VOWEL_FULL[one];
      rest = rest.slice(2);
      continue;
    }
    if (CONSONANTS[one]) {
      out += CONSONANTS[one];
      rest = rest.slice(1);
      continue;
    }
    if (VOWEL_KAR[one]) {
      out += out ? VOWEL_KAR[one] : VOWEL_FULL[one];
      rest = rest.slice(1);
      continue;
    }
    out += one;
    rest = rest.slice(1);
  }
  return out;
}

/** Multi-word dictionary phrases are applied first (e.g. "BCS (Health)"). */
const PHRASES = Object.entries(DICTIONARY)
  .filter(([k]) => k.includes(" "))
  .sort((a, b) => b[0].length - a[0].length);

export function transliterate(text: string): string {
  if (!text?.trim()) return "";
  if (!/[a-zA-Z]/.test(text)) return text;
  let out = text;
  for (const [phrase, bn] of PHRASES) {
    out = out.replace(new RegExp(phrase.replace(/\./g, "\\."), "gi"), bn);
  }
  return out
    .split(/(\s+|[(),/-])/)
    .map((part) => (/^[a-z.]+$/i.test(part) ? translitWord(part.replace(/\./g, "")) : part))
    .join("")
    .replace(/\s+/g, " ")
    .trim();
}
