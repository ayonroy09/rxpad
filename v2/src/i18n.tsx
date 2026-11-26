import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

export type Lang = "en" | "bn";

const STRINGS = {
  en: {
    appName: "Rx Pad 2.0",
    eyebrow: "Rx Pad 2.0 · Offline-first",
    headline: "Write prescriptions at the speed of thought",
    body: "A complete rewrite around one idea: every field autocompletes. 18,240 DGDA drugs, 3,004 hospitals and clinics, patients and visits — all searchable in English and Bangla, fully offline.",
    drugSearchTitle: "Drug search",
    drugSearchHint: "Brand, generic, strength, form or manufacturer",
    clinicSearchTitle: "Clinics & hospitals",
    clinicSearchHint: "Name, area or specialty — English or Bangla",
    searchPlaceholderDrugs: "e.g. Napa, cefixime, Square…",
    searchPlaceholderClinics: "e.g. Dhaka, hospital, হাসপাতাল…",
    statDrugs: "DGDA drugs",
    statFacilities: "hospitals & clinics",
    statLangs: "languages",
    emptyDrugs: "No drug matches that. Check the spelling or try the generic name.",
    emptyClinics: "No facility matches that. Try a district name or Bangla spelling.",
    initialHintDrugs: "Start typing — results appear as you go.",
    initialHintClinics: "Start typing — results appear as you go.",
    loading: "Loading catalog…",
    loadError: "The catalog failed to load.",
    retry: "Retry",
    selected: "Selected",
    generic: "Generic",
    strength: "Strength",
    form: "Form",
    maker: "Manufacturer",
    address: "Address",
    specialty: "Specialty",
    type: "Type",
    hospital: "Hospital",
    clinic: "Clinic",
    resultsCount: (n: number) => `${n} result${n === 1 ? "" : "s"}`,
    language: "বাংলা",
    langLabel: "Language",
    footer: "Personal edition · All data stays on this device",
    myClinic: "My clinic",
    myClinicHint: "Search the built-in directory of 3,004 hospitals and clinics and pick yours.",
    myClinicPlaceholder: "e.g. Niramoy, Dhaka, hospital…",
    useThisClinic: "Use this as my clinic",
    useThisDoctor: "This is me — use this doctor",
    onlineNote: "Not in the list? Search it online (OpenStreetMap, no account needed).",
    onlineSearch: "Search online",
    onlinePlaceholder: "Clinic name or area, e.g. Niramoy Mirpur",
    onlineNone: "Nothing found online. You can add your clinic by name later.",
    clinicNameBn: "Clinic name (Bangla)",
    phone: "Phone",
    email: "Email",
    taglineBn: "Tagline (Bangla)",
    appointmentPhone: "Appointment phone",
    visitTimeBn: "Visit time (Bangla)",
    offDayBn: "Off day (Bangla)",
    footerNoteBn: "Footer note (Bangla)",
    brandColor: "Brand colour",
    logoUpload: "Upload logo (background removed automatically)",
    logoBusy: "That image has a busy background — I couldn't remove it cleanly. Try a logo on a flat white or solid colour.",
    logoFailed: "Couldn't read that image. Try a PNG or JPG.",
    changeClinic: "Change clinic",
    doctors: "Doctors",
    activeDoctor: "Prescribing as",
    doctorPlaceholder: "Search saved doctors, e.g. Alam, BMDC…",
    doctorHint: "Saved doctors appear here as you type.",
    doctorEmpty: "No saved doctor matches. Add the doctor below.",
    addDoctor: "Add a doctor",
    drName: "Doctor name (English)",
    drNameBn: "Doctor name (Bangla)",
    translitHint: "auto-filled, fix by hand if needed",
    drDegrees: "Degrees (e.g. MBBS, MCPS)",
    drDegreesBn: "Degrees (Bangla)",
    drDesignation: "Designation",
    drBmdc: "BMDC registration no.",
    save: "Save",
    cancel: "Cancel",
    writeRx: "Write prescription",
    pName: "Patient name",
    pAge: "Age",
    pWeight: "Weight",
    pMobile: "Mobile",
    adviceLabel: "Advice (Bangla)",
    addDrugsHint: "Search the DGDA catalog and add medicines to the Rx.",
    addRx: "Add to Rx",
    doseLabel: "Dose (e.g. 1+0+1)",
    timingLabel: "When",
    timingBefore: "Before meal",
    timingAfter: "After meal",
    timingMiddle: "Mid-meal",
    durationLabel: "Days",
    remove: "Remove",
    bmdcShort: "BMDC",
    saveRx: "Save prescription",
    rxSaved: "Saved. Find it under History.",
    history: "History",
    historyEmpty: "No saved prescriptions yet.",
    restore: "Open",
    deleteRx: "Delete",
    pdf: "Download PDF",
    pdfShare: "Share PDF",
    pdfDone: "PDF saved.",
    pdfFailed: "Couldn't make the PDF.",
    pdfNoPad: "Write the prescription first.",
    dataUpdates: "Data updates",
    dataUpdatesHint:
      "Paste the link of a Google Sheet published to the web as CSV (File › Share › Publish to web › CSV). New rows become searchable clinics — no reinstall needed.",
    sheetPlaceholder: "https://docs.google.com/spreadsheets/d/…",
    sheetImport: "Import from sheet",
    sheetImported: (n: number) => `${n} clinics imported from the sheet.`,
    sheetCleared: "Imported clinics removed.",
    sheetFailed: "Couldn't read that sheet. Make sure it's published to the web as CSV.",
    sheetCount: (n: number) => `${n} imported clinics in use`,
    clearSheet: "Remove imported clinics",
    backup: "Backup & restore",
    backupHint: "One file with your clinic, logo, doctors and saved prescriptions. Optional passphrase encrypts it.",
    backupExport: "Download backup",
    backupPassphrase: "Passphrase (optional)",
    backupImport: "Restore from file",
    backupImported: "Backup restored.",
    backupFailed: "That file isn't a valid backup.",
    backupNeedPass: "This file is encrypted — enter its passphrase.",
  },
  bn: {
    appName: "আরএক্স প্যাড ২.০",
    eyebrow: "আরএক্স প্যাড ২.০ · অফলাইন-প্রথম",
    headline: "মুহূর্তেই লিখে ফেলুন প্রেসক্রিপশন",
    body: "একটিই ভাবনায় সম্পূর্ণ নতুন অ্যাপ: প্রতিটি ঘর অটোকমপ্লিট। ১৮,২৪০ ওষুধ, ৩,০০৪ হাসপাতাল ও ক্লিনিক, রোগী ও ভিজিট — ইংরেজি ও বাংলায় খোঁজা যায়, পুরোপুরি অফলাইনে।",
    drugSearchTitle: "ওষুধ খুঁজুন",
    drugSearchHint: "ব্র্যান্ড, জেনেরিক, মাত্রা, ধরন বা প্রস্তুতকারক",
    clinicSearchTitle: "ক্লিনিক ও হাসপাতাল",
    clinicSearchHint: "নাম, এলাকা বা বিভাগ — ইংরেজি বা বাংলায়",
    searchPlaceholderDrugs: "যেমন: নাপা, cefixime, Square…",
    searchPlaceholderClinics: "যেমন: ঢাকা, hospital, হাসপাতাল…",
    statDrugs: "ওষুধের তালিকা",
    statFacilities: "হাসপাতাল ও ক্লিনিক",
    statLangs: "ভাষা",
    emptyDrugs: "কোনো ওষুধ মেলেনি। বানান দেখে নিন বা জেনেরিক নাম লিখুন।",
    emptyClinics: "কোনো প্রতিষ্ঠান মেলেনি। জেলার নাম বা বাংলা বানানে চেষ্টা করুন।",
    initialHintDrugs: "লিখতে শুরু করুন — সাথে সাথে ফলাফল আসবে।",
    initialHintClinics: "লিখতে শুরু করুন — সাথে সাথে ফলাফল আসবে।",
    loading: "তালিকা লোড হচ্ছে…",
    loadError: "তালিকা লোড করা যায়নি।",
    retry: "আবার চেষ্টা",
    selected: "নির্বাচিত",
    generic: "জেনেরিক",
    strength: "মাত্রা",
    form: "ধরন",
    maker: "প্রস্তুতকারক",
    address: "ঠিকানা",
    specialty: "বিভাগ",
    type: "ধরন",
    hospital: "হাসপাতাল",
    clinic: "ক্লিনিক",
    resultsCount: (n: number) => `${n} টি ফলাফল`,
    language: "English",
    langLabel: "ভাষা",
    footer: "ব্যক্তিগত সংস্করণ · সব তথ্য এই ডিভাইসেই থাকে",
    myClinic: "আমার ক্লিনিক",
    myClinicHint: "অন্তর্ভুক্ত তালিকার ৩,০০৪ হাসপাতাল ও ক্লিনিক থেকে আপনারটি খুঁজে নিন।",
    myClinicPlaceholder: "যেমন: নিরাময়, ঢাকা, hospital…",
    useThisClinic: "এটাই আমার ক্লিনিক",
    useThisDoctor: "এটাই আমি — এই ডাক্তারকে বেছে নিন",
    onlineNote: "তালিকায় নেই? অনলাইনে খুঁজুন (OpenStreetMap, কোনো অ্যাকাউন্ট লাগে না)।",
    onlineSearch: "অনলাইনে খুঁজুন",
    onlinePlaceholder: "ক্লিনিকের নাম বা এলাকা, যেমন: নিরাময় মিরপুর",
    onlineNone: "অনলাইনে কিছু মেলেনি। পরে নাম লিখে যোগ করতে পারবেন।",
    clinicNameBn: "ক্লিনিকের নাম (বাংলা)",
    phone: "ফোন",
    email: "ইমেইল",
    taglineBn: "স্লোগান (বাংলা)",
    appointmentPhone: "অ্যাপয়েন্টমেন্ট ফোন",
    visitTimeBn: "রোগী দেখার সময় (বাংলা)",
    offDayBn: "বার্ষিক বন্ধ (বাংলা)",
    footerNoteBn: "ফুটার নোট (বাংলা)",
    brandColor: "ব্র্যান্ড রং",
    logoUpload: "লোগো আপলোড (ব্যাকগ্রাউন্ড নিজেই মুছে যাবে)",
    logoBusy: "ছবিটির ব্যাকগ্রাউন্ড জটিল — পরিষ্কাভাবে মুছা যায়নি। সাদা বা এক রঙের পটভূমির লোগো দিন।",
    logoFailed: "ছবিটি পড়া যায়নি। PNG বা JPG দিন।",
    changeClinic: "ক্লিনিক বদলান",
    doctors: "ডাক্তার",
    activeDoctor: "প্রেসক্রিপশন দিচ্ছেন",
    doctorPlaceholder: "সংরক্ষিত ডাক্তার খুঁজুন, যেমন: আলম, BMDC…",
    doctorHint: "লিখলেই সংরক্ষিত ডাক্তাররা এখানে আসবে।",
    doctorEmpty: "মেলা ডাক্তার নেই। নিচে যোগ করুন।",
    addDoctor: "ডাক্তার যোগ করুন",
    drName: "ডাক্তারের নাম (ইংরেজি)",
    drNameBn: "ডাক্তারের নাম (বাংলা)",
    translitHint: "নিজে থেকেই লেখা হবে, দরকারে হাতে ঠিক করুন",
    drDegrees: "ডিগ্রি (যেমন MBBS, MCPS)",
    drDegreesBn: "ডিগ্রি (বাংলা)",
    drDesignation: "পদবি",
    drBmdc: "বিএমডিসি নিবন্ধন নম্বর",
    save: "সংরক্ষণ",
    cancel: "বাতিল",
    writeRx: "প্রেসক্রিপশন লিখুন",
    pName: "রোগীর নাম",
    pAge: "বয়স",
    pWeight: "ওজন",
    pMobile: "মোবাইল",
    adviceLabel: "পরামর্শ (বাংলা)",
    addDrugsHint: "ওষুধের তালিকা থেকে খুঁজে ℞-তে যোগ করুন।",
    addRx: "℞-তে যোগ",
    doseLabel: "মাত্রা (যেমন 1+0+1)",
    timingLabel: "কখন",
    timingBefore: "খাওয়ার আগে",
    timingAfter: "খাওয়ার পরে",
    timingMiddle: "খাওয়ার মাঝে",
    durationLabel: "দিন",
    remove: "বাদ",
    bmdcShort: "বিএমডিসি",
    saveRx: "প্রেসক্রিপশন সংরক্ষণ",
    rxSaved: "সংরক্ষিত। ইতিহাসে পাবেন।",
    history: "ইতিহাস",
    historyEmpty: "এখনও কোনো সংরক্ষিত প্রেসক্রিপশন নেই।",
    restore: "খুলুন",
    deleteRx: "মুছুন",
    pdf: "পিডিএফ নামান",
    pdfShare: "পিডিএফ শেয়ার",
    pdfDone: "পিডিএফ সংরক্ষিত।",
    pdfFailed: "পিডিএফ বানানো গেল না।",
    pdfNoPad: "আগে প্রেসক্রিপশন লিখুন।",
    dataUpdates: "ডেটা আপডেট",
    dataUpdatesHint:
      "ওয়েবে CSV হিসেবে প্রকাশিত একটি Google Sheet-এর লিংক দিন (File › Share › Publish to web › CSV)। নতুন সারিগুলো ক্লিনিক হিসেবে খোঁজা যাবে — আবার ইনস্টল লাগবে না।",
    sheetPlaceholder: "https://docs.google.com/spreadsheets/d/…",
    sheetImport: "শিট থেকে আমদানি",
    sheetImported: (n: number) => `শিট থেকে ${n} টি ক্লিনিক যোগ হয়েছে।`,
    sheetCleared: "আমদানি করা ক্লিনিক মুছে গেছে।",
    sheetFailed: "শিটটি পড়া গেল না। ওয়েবে CSV হিসেবে প্রকাশ করেছেন কি না দেখুন।",
    sheetCount: (n: number) => `${n} টি আমদানি করা ক্লিনিক চালু আছে`,
    clearSheet: "আমদানি করা ক্লিনিক সরান",
    backup: "ব্যাকআপ ও পুনরুদ্ধার",
    backupHint: "আপনার ক্লিনিক, লোগো, ডাক্তার ও সংরক্ষিত প্রেসক্রিপশন এক ফাইলে। চাইলে পাসফ্রেজ দিয়ে এনক্রিপ্ট হবে।",
    backupExport: "ব্যাকআপ নামান",
    backupPassphrase: "পাসফ্রেজ (ঐচ্ছিক)",
    backupImport: "ফাইল থেকে ফেরান",
    backupImported: "ব্যাকআপ ফেরানো হয়েছে।",
    backupFailed: "এটি বৈধ ব্যাকআপ ফাইল নয়।",
    backupNeedPass: "ফাইলটি এনক্রিপ্ট করা — পাসফ্রেজ দিন।",
  },
};

export type Strings = (typeof STRINGS)["en"];

interface I18nValue {
  lang: Lang;
  t: Strings;
  setLang: (lang: Lang) => void;
}

const I18nContext = createContext<I18nValue | null>(null);

function initialLang(): Lang {
  try {
    const saved = localStorage.getItem("rx2.lang");
    if (saved === "en" || saved === "bn") return saved;
  } catch {
    /* storage unavailable */
  }
  return "en";
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initialLang);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.body.setAttribute("lang", lang);
    try {
      localStorage.setItem("rx2.lang", lang);
    } catch {
      /* storage unavailable */
    }
  }, [lang]);

  const setLang = useCallback((next: Lang) => setLangState(next), []);

  return (
    <I18nContext.Provider value={{ lang, t: STRINGS[lang], setLang }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n(): I18nValue {
  const value = useContext(I18nContext);
  if (!value) throw new Error("useI18n outside provider");
  return value;
}
