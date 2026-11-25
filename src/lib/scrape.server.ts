// Server-only scrapers for public Bangladeshi medicine / doctor listings.
// Plain fetch + regex parsing so it stays Worker-safe (no DOM, no native deps).

const UA = "Mozilla/5.0 (compatible; RxPadBot/1.0; +prescription-pad; contact: admin)";

export type ScrapedMedicine = {
  source_ref: string;
  brand_name: string;
  generic_name: string;
  strength: string;
  dosage_form: string;
  manufacturer: string;
};

export type ScrapedProvider = {
  entity_type: "doctor" | "clinic";
  source_ref: string;
  display_name_en: string;
  qualifications_en: string;
  specialty_en: string;
  hospital_en: string;
  bmdc_no: string | null;
  address_en: string;
  mobile: string;
  website: string;
  logo_url: string | null;
  visit_time_en: string;
  chamber_en: string;
};

function decode(input: string): string {
  return input
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;|&#x27;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#x([0-9a-f]+);|&#(\d+);/gi, (entity: string, hex?: string, dec?: string) => {
      const cp = hex ? Number.parseInt(hex, 16) : Number(dec);
      return Number.isInteger(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : entity;
    })
    .replace(/\s+/g, " ")
    .trim();
}

/** Like getHtml, but only a 404 means "no page"; blocks/server errors throw so batch jobs pause instead of finishing early. */
async function getHtmlStrict(url: string, timeoutMs = 15000): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      headers: { "user-agent": UA, accept: "text/html" },
      signal: controller.signal,
    });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`Scraper request failed: HTTP ${response.status} (${url})`);
    return await response.text();
  } finally {
    clearTimeout(timer);
  }
}

async function getHtml(url: string, timeoutMs = 15000): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      headers: { "user-agent": UA, accept: "text/html" },
      signal: controller.signal,
    });
    if (!response.ok) return null;
    return await response.text();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/* ------------------------------ MedEx medicines ----------------------------- */

const MEDEX = "https://medex.com.bd";

function parseBrandCards(html: string): ScrapedMedicine[] {
  const out: ScrapedMedicine[] = [];
  const cardRe =
    /<a href="https:\/\/medex\.com\.bd\/brands\/(\d+)\/[^"]*" class="brand-card">([\s\S]*?)<\/a>/g;
  let match: RegExpExecArray | null;
  while ((match = cardRe.exec(html))) {
    const [, id, body] = match;
    const pick = (cls: string) => {
      const found = new RegExp(`<div class="brand-card__${cls}">([\\s\\S]*?)<\\/div>`).exec(body);
      return found ? decode(found[1]) : "";
    };
    const nameMatch = /<span class="brand-card__name">([\s\S]*?)<\/span>/.exec(body);
    const formMatch = /title='([^']*)' class='dosage-icon'/.exec(body);
    const brand = nameMatch ? decode(nameMatch[1]) : "";
    if (!brand) continue;
    out.push({
      source_ref: id,
      brand_name: brand,
      generic_name: pick("generic"),
      strength: pick("strength"),
      dosage_form: formMatch ? decode(formMatch[1]) : "",
      manufacturer: pick("company"),
    });
  }
  return out;
}

export async function fetchMedexBrandPage(page: number): Promise<ScrapedMedicine[]> {
  const html = await getHtmlStrict(`${MEDEX}/brands?page=${page}`);
  return html ? parseBrandCards(html) : [];
}

export async function searchMedexBrands(term: string): Promise<ScrapedMedicine[]> {
  const query = encodeURIComponent(term.trim());
  if (!query) return [];
  const html = await getHtml(`${MEDEX}/search?search=${query}`, 9000);
  if (!html) return [];
  const out: ScrapedMedicine[] = [];
  const rowRe = /<div class="search-result-row">([\s\S]*?)<\/div>\s*<p>([\s\S]*?)<\/p>/g;
  let match: RegExpExecArray | null;
  while ((match = rowRe.exec(html)) && out.length < 25) {
    const [, head, description] = match;
    const form = /title='([^']*)' class='dosage-icon'/.exec(head)?.[1] ?? "";
    const link = /href="https:\/\/medex\.com\.bd\/brands\/(\d+)\/[^"]*"[^>]*>([\s\S]*?)<\/a>/.exec(
      head,
    );
    if (!link) continue;
    const title = decode(link[2]);
    const withoutForm = title.replace(/\s*\([^)]*\)\s*$/, "").trim();
    const strength =
      /([\d.]+\s?(?:mg|gm|g|ml|mcg|iu|%)[^()]*)$/i.exec(withoutForm)?.[1]?.trim() ?? "";
    const brand = strength
      ? withoutForm.slice(0, withoutForm.length - strength.length).trim()
      : withoutForm;
    const text = decode(description);
    const generic = /<i>\(([^<]*)\)<\/i>/.exec(description)?.[1] ?? "";
    const manufacturer = /manufactured by (.+?)\.?$/i.exec(text)?.[1]?.trim() ?? "";
    out.push({
      source_ref: link[1],
      brand_name: brand || title,
      generic_name: decode(generic),
      strength,
      dosage_form: decode(form),
      manufacturer,
    });
  }
  return out;
}

/* --------------------------- doctorbangladesh.com --------------------------- */

const DB = "https://www.doctorbangladesh.com";

export const DIRECTORY_CITIES = [
  "dhaka",
  "chittagong",
  "sylhet",
  "rajshahi",
  "khulna",
  "rangpur",
  "mymensingh",
  "barisal",
  "bogura",
  "cumilla",
  "narayanganj",
  "pabna",
  "kushtia",
];

/** Discover the specialty listing URLs for a city hub page. */
export async function fetchCitySpecialtyPaths(city: string): Promise<string[]> {
  const html = await getHtmlStrict(`${DB}/doctors-${city}/`);
  if (!html) return [];
  const re = new RegExp(`href="https://www\\.doctorbangladesh\\.com/([a-z0-9-]+-${city})/"`, "g");
  const set = new Set<string>();
  let match: RegExpExecArray | null;
  while ((match = re.exec(html))) {
    const path = match[1];
    // Skip the hub pages themselves; only specialty listings carry doctor cards.
    if (path.startsWith("doctors-") || path.startsWith("hospitals-")) continue;
    set.add(path);
  }
  return [...set];
}

function parseDoctorCards(html: string): ScrapedProvider[] {
  const out: ScrapedProvider[] = [];
  const cards = html.split('<div class="doctor"').slice(1);
  for (const raw of cards) {
    const body = raw.split('<a class="call-now"')[0];
    const slug = /doctorbangladesh\.com\/([a-z0-9-]+)\/"/.exec(body)?.[1] ?? "";
    const name = decode(/<h3 class="title">[\s\S]*?>([^<]+)<\/a>/.exec(body)?.[1] ?? "");
    if (!name || !slug) continue;
    const li = (title: string) =>
      decode(new RegExp(`<li title="${title}">([\\s\\S]*?)<\\/li>`).exec(body)?.[1] ?? "");
    const specialty = decode(
      /<li class="speciality" title="Specialty">([\s\S]*?)<\/li>/.exec(body)?.[1] ?? "",
    );
    const bmdc = /BMDC Reg\.? No:?\s*([A-Za-z0-9-]+)/.exec(body)?.[1] ?? null;
    const photo =
      /<img[^>]+src="(https:\/\/www\.doctorbangladesh\.com\/wp-content\/[^"]+)"/.exec(body)?.[1] ??
      null;
    const chamberBlock = body.split('class="chamber-info"')[1] ?? "";
    const chamber = decode(/<li title="Chamber">([\s\S]*?)<\/li>/.exec(chamberBlock)?.[1] ?? "");
    const address = decode(
      /<li title="Address">([\s\S]*?)<\/li>/.exec(chamberBlock)?.[1] ?? "",
    ).replace(/^Address:\s*/i, "");
    const visit = decode(
      /<li title="Visiting Hour">([\s\S]*?)<\/li>/.exec(chamberBlock)?.[1] ?? "",
    ).replace(/^Visiting Hour:\s*/i, "");

    out.push({
      entity_type: "doctor",
      source_ref: slug,
      display_name_en: name,
      qualifications_en: li("Degree"),
      specialty_en: specialty || li("Designation"),
      hospital_en: li("Workplace") || chamber,
      bmdc_no: bmdc,
      address_en: address,
      mobile: "",
      website: `${DB}/${slug}/`,
      logo_url: photo,
      visit_time_en: visit,
      chamber_en: chamber,
    });
  }
  return out;
}

export async function fetchDoctorListing(path: string, page: number): Promise<ScrapedProvider[]> {
  const url = page <= 1 ? `${DB}/${path}/` : `${DB}/${path}/page/${page}/`;
  const html = await getHtmlStrict(url);
  return html ? parseDoctorCards(html) : [];
}

export async function searchDoctorsLive(term: string): Promise<ScrapedProvider[]> {
  const query = encodeURIComponent(term.trim());
  if (!query) return [];
  const html = await getHtml(`${DB}/?s=${query}`, 9000);
  if (!html) return [];
  const cards = parseDoctorCards(html);
  if (cards.length) return cards.slice(0, 15);
  return parseProfilePage(html);
}

/** Search results sometimes land straight on a single doctor profile page. */
function parseProfilePage(html: string): ScrapedProvider[] {
  const name = decode(/<h1[^>]*>([\s\S]*?)<\/h1>/.exec(html)?.[1] ?? "");
  const slug = /rel="canonical" href="https:\/\/www\.doctorbangladesh\.com\/([a-z0-9-]+)\//.exec(
    html,
  )?.[1];
  if (!name || !slug) return [];
  const after = (label: string) =>
    decode(
      new RegExp(`${label}[^<]*<\\/[a-z]+>\\s*<[^>]*>([\\s\\S]{0,200}?)<`, "i").exec(html)?.[1] ??
        "",
    );
  const bmdc = /BMDC Reg\.? No:?\s*([A-Za-z0-9-]+)/.exec(html)?.[1] ?? null;
  return [
    {
      entity_type: "doctor",
      source_ref: slug,
      display_name_en: name,
      qualifications_en: after("Degree"),
      specialty_en: after("Specialty"),
      hospital_en: after("Workplace"),
      bmdc_no: bmdc,
      address_en: after("Address"),
      mobile: "",
      website: `${DB}/${slug}/`,
      logo_url: null,
      visit_time_en: after("Visiting Hour"),
      chamber_en: after("Chamber"),
    },
  ];
}
