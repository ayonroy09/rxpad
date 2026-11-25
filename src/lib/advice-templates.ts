export type AdviceTemplate = {
  id: string;
  category:
    | "সাধারণ"
    | "ওষুধ নিরাপত্তা"
    | "জীবনযাপন"
    | "ডায়াবেটিস"
    | "উচ্চ রক্তচাপ"
    | "মানসিক স্বাস্থ্য"
    | "শ্বাসতন্ত্র"
    | "জরুরি সতর্কতা";
  text: string;
  contextSensitive?: boolean;
};

// Conservative starter copy only. These snippets are never auto-selected;
// the prescriber must decide whether each item fits the individual patient.
export const ADVICE_TEMPLATES: AdviceTemplate[] = [
  {
    id: "general-adherence",
    category: "সাধারণ",
    text: "ওষুধ নিয়মিত ও নির্ধারিত সময়ে সেবন করবেন।",
  },
  {
    id: "general-no-change",
    category: "সাধারণ",
    text: "চিকিৎসকের পরামর্শ ছাড়া ওষুধ বন্ধ বা মাত্রা পরিবর্তন করবেন না।",
  },
  {
    id: "general-followup",
    category: "সাধারণ",
    text: "নির্ধারিত তারিখে ফলো-আপ করবেন; সমস্যা বাড়লে আগেই যোগাযোগ করবেন।",
  },
  {
    id: "general-documents",
    category: "সাধারণ",
    text: "পরবর্তী সাক্ষাতে আগের প্রেসক্রিপশন ও পরীক্ষার রিপোর্ট সঙ্গে আনবেন।",
  },
  {
    id: "general-tests",
    category: "সাধারণ",
    text: "পরামর্শ অনুযায়ী নির্ধারিত পরীক্ষা সম্পন্ন করবেন।",
  },
  {
    id: "general-allergy",
    category: "সাধারণ",
    text: "কোনো ওষুধে অ্যালার্জি বা অস্বাভাবিক প্রতিক্রিয়া হলে দ্রুত চিকিৎসকের সঙ্গে যোগাযোগ করবেন।",
  },
  {
    id: "general-disclose",
    category: "সাধারণ",
    text: "অন্য চিকিৎসকের ওষুধ, হারবাল পণ্য বা সাপ্লিমেন্ট নিলে চিকিৎসককে জানাবেন।",
  },
  {
    id: "general-rest",
    category: "সাধারণ",
    text: "পর্যাপ্ত বিশ্রাম নেবেন এবং নিয়মিত ঘুমের অভ্যাস বজায় রাখবেন।",
  },

  {
    id: "safety-children",
    category: "ওষুধ নিরাপত্তা",
    text: "সব ওষুধ শিশুদের নাগালের বাইরে নিরাপদ স্থানে রাখবেন।",
  },
  {
    id: "safety-share",
    category: "ওষুধ নিরাপত্তা",
    text: "নিজের ওষুধ অন্য কাউকে দেবেন না এবং অন্যের ওষুধ সেবন করবেন না।",
  },
  {
    id: "safety-pack",
    category: "ওষুধ নিরাপত্তা",
    text: "ওষুধ মূল প্যাকেট ও লেবেলসহ সংরক্ষণ করবেন।",
  },
  {
    id: "safety-expiry",
    category: "ওষুধ নিরাপত্তা",
    text: "মেয়াদোত্তীর্ণ বা রং-গন্ধ পরিবর্তিত ওষুধ ব্যবহার করবেন না।",
  },
  {
    id: "safety-missed",
    category: "ওষুধ নিরাপত্তা",
    text: "কোনো ডোজ বাদ পড়লে একসঙ্গে দ্বিগুণ ডোজ নেবেন না; চিকিৎসক বা ফার্মাসিস্টের পরামর্শ নিন।",
    contextSensitive: true,
  },
  {
    id: "safety-driving",
    category: "ওষুধ নিরাপত্তা",
    text: "ওষুধে ঘুম বা মাথা ঝিমঝিম করলে গাড়ি চালানো ও ঝুঁকিপূর্ণ যন্ত্র ব্যবহার থেকে বিরত থাকবেন।",
    contextSensitive: true,
  },
  {
    id: "safety-antibiotic",
    category: "ওষুধ নিরাপত্তা",
    text: "অ্যান্টিবায়োটিক চিকিৎসকের নির্দেশিত সময় পর্যন্ত সেবন করবেন।",
    contextSensitive: true,
  },
  {
    id: "safety-list",
    category: "ওষুধ নিরাপত্তা",
    text: "চলমান সব ওষুধের হালনাগাদ তালিকা সঙ্গে রাখবেন।",
  },
  {
    id: "safety-pregnancy",
    category: "ওষুধ নিরাপত্তা",
    text: "গর্ভাবস্থা, গর্ভধারণের পরিকল্পনা বা স্তন্যদান থাকলে ওষুধ শুরুর আগে চিকিৎসককে জানাবেন।",
    contextSensitive: true,
  },

  {
    id: "life-walk",
    category: "জীবনযাপন",
    text: "শারীরিক সক্ষমতা অনুযায়ী নিয়মিত হাঁটাচলা করবেন।",
    contextSensitive: true,
  },
  {
    id: "life-stress",
    category: "জীবনযাপন",
    text: "মানসিক চাপ কমাতে নিয়মিত বিশ্রাম ও ধীর শ্বাস-প্রশ্বাসের অনুশীলন করবেন।",
  },
  {
    id: "life-tobacco",
    category: "জীবনযাপন",
    text: "ধূমপান, জর্দা, গুল ও অন্যান্য তামাকজাত দ্রব্য পরিহার করবেন।",
  },
  { id: "life-substances", category: "জীবনযাপন", text: "অ্যালকোহল ও মাদকদ্রব্য পরিহার করবেন।" },
  {
    id: "life-diet",
    category: "জীবনযাপন",
    text: "সুষম খাবার খাবেন; অতিরিক্ত তেল, ভাজাপোড়া ও প্রক্রিয়াজাত খাবার কমাবেন।",
  },
  {
    id: "life-water",
    category: "জীবনযাপন",
    text: "পর্যাপ্ত পানি পান করবেন—যদি পানি সীমিত রাখার নির্দেশ না থাকে।",
    contextSensitive: true,
  },

  {
    id: "dm-monitor",
    category: "ডায়াবেটিস",
    text: "পরামর্শ অনুযায়ী রক্তের গ্লুকোজ মেপে ফল লিখে রাখবেন।",
    contextSensitive: true,
  },
  {
    id: "dm-meals",
    category: "ডায়াবেটিস",
    text: "ডায়াবেটিসের ওষুধ বা ইনসুলিন নিলে খাবার বাদ দেওয়ার আগে চিকিৎসকের নির্দেশ মেনে চলবেন।",
    contextSensitive: true,
  },
  {
    id: "dm-hypo",
    category: "ডায়াবেটিস",
    text: "ঘাম, কাঁপুনি, দুর্বলতা বা বিভ্রান্তি হলে রক্তের গ্লুকোজ পরীক্ষা করুন এবং পূর্বনির্ধারিত হাইপোগ্লাইসেমিয়া পরিকল্পনা অনুসরণ করুন।",
    contextSensitive: true,
  },
  {
    id: "dm-feet",
    category: "ডায়াবেটিস",
    text: "প্রতিদিন পা পরীক্ষা করবেন; ক্ষত, ফোসকা, লালভাব বা সংক্রমণ হলে দ্রুত দেখাবেন।",
    contextSensitive: true,
  },

  {
    id: "htn-log",
    category: "উচ্চ রক্তচাপ",
    text: "পরামর্শ অনুযায়ী রক্তচাপ মেপে তারিখসহ লিখে রাখবেন।",
    contextSensitive: true,
  },
  {
    id: "htn-salt",
    category: "উচ্চ রক্তচাপ",
    text: "খাবারে অতিরিক্ত লবণ এবং বেশি লবণযুক্ত প্রক্রিয়াজাত খাবার কমাবেন।",
    contextSensitive: true,
  },
  {
    id: "htn-adherence",
    category: "উচ্চ রক্তচাপ",
    text: "উপসর্গ না থাকলেও রক্তচাপের ওষুধ চিকিৎসকের নির্দেশ অনুযায়ী চালিয়ে যাবেন।",
    contextSensitive: true,
  },

  {
    id: "mh-caregiver",
    category: "মানসিক স্বাস্থ্য",
    text: "রোগীর সম্মতি ও চিকিৎসা পরিকল্পনা অনুযায়ী পরিবারের বিশ্বস্ত সদস্য নিয়মিত ওষুধ নেওয়া ও ফলো-আপে সহায়তা করবেন।",
    contextSensitive: true,
  },
  {
    id: "mh-secure",
    category: "মানসিক স্বাস্থ্য",
    text: "আত্মক্ষতি বা অতিরিক্ত ওষুধ সেবনের ঝুঁকি থাকলে চিকিৎসকের পরিকল্পনা অনুযায়ী ওষুধ তালাবদ্ধ স্থানে রাখবেন এবং দায়িত্বশীল প্রাপ্তবয়স্কের তত্ত্বাবধানে দেবেন।",
    contextSensitive: true,
  },
  {
    id: "mh-no-stop",
    category: "মানসিক স্বাস্থ্য",
    text: "মানসিক রোগের ওষুধ হঠাৎ বন্ধ করবেন না; পরিবর্তনের আগে চিকিৎসকের সঙ্গে কথা বলবেন।",
    contextSensitive: true,
  },
  {
    id: "mh-sleep",
    category: "মানসিক স্বাস্থ্য",
    text: "প্রতিদিন একই সময়ে ঘুমানো ও জাগার চেষ্টা করবেন এবং রাত জাগা কমাবেন।",
  },
  {
    id: "mh-observe",
    category: "মানসিক স্বাস্থ্য",
    text: "পরিবারের সদস্যরা আচরণ, ঘুম, অস্থিরতা ও ওষুধের পার্শ্বপ্রতিক্রিয়ার পরিবর্তন লক্ষ্য করবেন।",
    contextSensitive: true,
  },
  {
    id: "mh-followup",
    category: "মানসিক স্বাস্থ্য",
    text: "নির্ধারিত মানসিক স্বাস্থ্য ফলো-আপ বাদ দেবেন না।",
    contextSensitive: true,
  },
  {
    id: "mh-sedation",
    category: "মানসিক স্বাস্থ্য",
    text: "ওষুধে অতিরিক্ত ঘুম হলে গাড়ি চালাবেন না এবং চিকিৎসককে জানাবেন।",
    contextSensitive: true,
  },
  {
    id: "mh-substances",
    category: "মানসিক স্বাস্থ্য",
    text: "অ্যালকোহল ও মাদকদ্রব্য মানসিক উপসর্গ ও ওষুধের পার্শ্বপ্রতিক্রিয়া বাড়াতে পারে; পরিহার করবেন।",
    contextSensitive: true,
  },

  {
    id: "resp-technique",
    category: "শ্বাসতন্ত্র",
    text: "ইনহেলার ব্যবহারের সঠিক কৌশল চিকিৎসক বা প্রশিক্ষিত স্বাস্থ্যকর্মীর কাছে দেখিয়ে নেবেন।",
    contextSensitive: true,
  },
  {
    id: "resp-smoke",
    category: "শ্বাসতন্ত্র",
    text: "ধোঁয়া, ধুলা ও পরিচিত শ্বাসকষ্টের উদ্দীপক যতটা সম্ভব এড়িয়ে চলবেন।",
    contextSensitive: true,
  },

  {
    id: "urgent-breathing",
    category: "জরুরি সতর্কতা",
    text: "তীব্র শ্বাসকষ্ট, ঠোঁট নীল হওয়া বা কথা বলতে কষ্ট হলে জরুরি চিকিৎসা নিন।",
    contextSensitive: true,
  },
  {
    id: "urgent-neuro",
    category: "জরুরি সতর্কতা",
    text: "হঠাৎ মুখ বেঁকে যাওয়া, এক পাশ দুর্বল হওয়া বা কথা জড়িয়ে গেলে জরুরি চিকিৎসা নিন।",
    contextSensitive: true,
  },
  {
    id: "urgent-chest",
    category: "জরুরি সতর্কতা",
    text: "বুকে তীব্র চাপ বা ব্যথা, শ্বাসকষ্ট, অজ্ঞানভাব বা ঠান্ডা ঘাম হলে জরুরি চিকিৎসা নিন।",
    contextSensitive: true,
  },
  {
    id: "urgent-selfharm",
    category: "জরুরি সতর্কতা",
    text: "আত্মহানির চিন্তা, চেষ্টা, গুরুতর অস্থিরতা বা অন্যের ক্ষতির ঝুঁকি দেখা দিলে রোগীকে একা না রেখে জরুরি সহায়তা নিন।",
    contextSensitive: true,
  },
];

export const ADVICE_CATEGORIES = [
  "সব",
  ...new Set(ADVICE_TEMPLATES.map((template) => template.category)),
] as const;
