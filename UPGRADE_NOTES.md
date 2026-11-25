# RxBN advanced profile, medicine, and advice upgrade

## What changed

- Medicine autocomplete searches the doctor's recent prescriptions immediately
  and an optional licensed `medicine_catalog` table.
- Medicines now preserve brand/trade name, generic, manufacturer, dosage form,
  strength, dose, instruction, duration, and catalog ID.
- The printed prescription no longer labels every item as a tablet.
- Settings now has doctor/clinic directory search with source provenance,
  editable imported fields, logo upload, brand color, clinic contacts, and a
  live A4 preview.
- The footer is a bilingual branded information block with clinic identity,
  addresses, email/website, appointment phone, schedule, off day, and a custom
  highlight.
- New prescriptions store an immutable branding snapshot; changing Settings no
  longer changes the identity shown on historical prescriptions.
- A searchable Bangla advice library includes conservative starter templates,
  category filters, context-sensitive warnings, and database support for a
  larger reviewed library.
- Save & Print waits for the saved prescription, profile, fonts, and print
  portal instead of racing the detail-page navigation.
- New visit dates use the local calendar date instead of UTC.
- Selecting a legacy patient without an ID no longer reuses the previously
  selected patient's ID.
- New accounts no longer inherit another real doctor's name/BMDC details from
  schema defaults.
- `.env` is ignored and a safe `.env.example` is included.

## Apply the database changes

Apply these migrations in filename order after the existing migrations:

1. `20260919000000_add_medicine_catalog.sql`
2. `20260919001000_add_provider_directory_branding.sql`
3. `20260919002000_add_advice_library.sql`

The second migration creates a public-read logo bucket with authenticated,
user-folder-isolated writes and backfills a best-effort branding snapshot for
existing prescriptions.

## Important production boundaries

- `provider_directory` and `medicine_catalog` are intentionally empty until a
  licensed or authorized data feed is connected.
- BMDC CAPTCHA automation and public-directory scraping are not part of this
  build.
- Confirm every imported identity, qualification, logo right, medicine source,
  and clinical advice template before production use.
- Before supporting several doctors under one clinic login, implement explicit
  organizations, memberships, clinic doctors, branches, and organization-scoped
  patient/prescription queries as described in `DIRECTORY_INTEGRATION.md`.

## Verification completed

- TypeScript: `tsc --noEmit`
- Lint on every changed TypeScript/TSX file
- Production Vite/Nitro build
