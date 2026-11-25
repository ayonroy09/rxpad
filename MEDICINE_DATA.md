# Medicine catalog integration

The prescription editor now searches two sources:

1. the doctor's recent prescriptions (available immediately), and
2. `public.medicine_catalog` (added by the 2026-09-19 Supabase migration).

Selecting a result snapshots its brand/trade name, generic, strength, dosage
form, manufacturer, and catalog ID inside the prescription JSON. This is
intentional: a later catalog correction must not silently change an old signed
prescription.

## Recommended Bangladesh source

Use a sanctioned DGHS/DGDA feed or versioned export. Bangladesh's Core FHIR
guide publishes a DGDA Registered Drugs value set and Medication profile:

- https://fhir.dghs.gov.bd/core/ValueSet-dgda-registered-drugs.html
- https://fhir.dghs.gov.bd/core/StructureDefinition-bd-medication.html
- https://info.dgda.gov.bd/allopathic-medicines

Confirm commercial reuse, caching, attribution, rate limits, and update access
in writing before copying registry records. Load shared provider records with a
trusted server/service role and `owner_id = NULL`; never put a service-role key
in this web app.

Suggested mapping:

| Provider value                | `medicine_catalog` column                                          |
| ----------------------------- | ------------------------------------------------------------------ |
| DGDA/product code             | `dgda_code`                                                        |
| Trade/product name            | `brand_name`                                                       |
| Active ingredient             | `generic_name`                                                     |
| Strength                      | `strength`                                                         |
| Dose form                     | `dosage_form`                                                      |
| Manufacturer                  | `manufacturer`                                                     |
| Registration/retirement state | `registration_status`, `is_active`                                 |
| Feed/version metadata         | `source_name`, `source_ref`, `source_version`, `source_updated_at` |

## Do not scrape retail/reference sites

MedEx's terms prohibit automated harvesting without written consent, and no
public Arogga developer API or bulk-data licence is documented. Ask either
company for a licensed API/export and build a provider adapter if they agree.
Do not call a retailer on every keystroke: sync a validated, versioned copy to
the local catalog instead.

- https://medex.com.bd/terms-of-use
- https://www.arogga.com/page/tos

## What is committed today

The owner requested bundling the data for personal, non-commercial use, so:

- `offline/public/medicines.json` (DGDA registered-drugs catalog, 18,240 rows)
  is committed and un-gitignored.
- `data/directory-pack.json` (3,004 hospitals/clinics) comes from the open
  Bangladesh Healthsites dataset on HDX, not a retail site; see `data/README.md`.

Commercial reuse of either still needs the license checks above.

## Clinical safeguards for the next release

- require explicit strength and dosage-form confirmation;
- show similar-name and duplicate-ingredient warnings;
- retain retired products for old prescriptions but prevent new selection;
- audit catalog versions and prescription amendments;
- use a separately licensed clinical knowledge base for allergy, interaction,
  pregnancy, renal-dose, and duplicate-therapy alerts.
