# Bundled Bangladesh data

Committed at the owner's request for personal (non-commercial) use.

## Medicines

`offline/public/medicines.json` — the DGDA registered-drugs catalog
(18,240 brand rows: trade name, generic, strength, dose form, manufacturer),
loaded by the offline app's medicine search. Provenance and license caveats for
commercial reuse: see `../MEDICINE_DATA.md`.

## Hospitals and clinics

`directory-pack.json` — 3,004 named health facilities (hospital / clinic,
with specialty and address where available), built from the
[Bangladesh Healthsites](https://data.humdata.org/dataset/bangladesh-healthsites)
dataset on HDX (healthsites.io / OpenStreetMap contributors, open data).
Pharmacies and unnamed nodes were filtered out; duplicate names per address were
collapsed. Pharmacies and unnamed nodes were filtered out.

Import it on-device by signing first (the app rejects unsigned packs):

```
LICENSE_SIGNING_SEED=... bun tools/sign-datapack.ts data/directory-pack.json > directory-pack.signed.json
```

then in the app: Settings › Data packs › Import data pack.
