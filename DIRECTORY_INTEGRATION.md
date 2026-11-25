# Doctor and clinic directory integration

The Settings screen now searches `public.provider_directory`, shows source
provenance, lets the user review a match, and applies doctor or clinic fields to
the live prescription preview. The table intentionally contains no scraped
records in this archive.

## Clinic and diagnostic-center source

Use the authenticated DGHS Facility Registry API after obtaining credentials
and data-sharing terms:

- https://en.info.shr.dghs.gov.bd/technical-support/facility-registry/
- https://hrm.dghs.gov.bd/public/facility-registry

Run synchronization on a trusted server with `updatedSince`, store only the
minimum fields needed for search and letterhead setup, and write shared rows
with a service-role client. Never place a service-role key in the browser.

A Facility Registry match means only that the record matched the registry. It
must not be shown as a current licence. Require the clinic to claim the profile,
approve the logo, and provide current licence evidence before production use.

## Doctor and BMDC source

BMDC's public portal requires an exact registration number, MBBS/BDS selection,
and a human CAPTCHA. It has no public name-search API or bulk export, and its
terms prohibit republication without written consent:

- https://verify.bmdc.org.bd/portal/
- https://www.bmdc.org.bd/termsofuse
- https://www.bmdc.org.bd/upl/doc/news/TWDPJg23efU6.pdf

Do not scrape, automate the CAPTCHA, or label a portal result "BMDC verified".
Recommended states are:

- `self_reported`
- `portal_checked` (informational, with checked date)
- `document_verified` (signed/sealed BMDC evidence reviewed)

Doctor name search should initially cover doctors who claimed and consented to
their first-party profile. If DGHS grants Provider Registry access, request a
privacy-minimized search feed and do not import DOB, NID, parents, home address,
blood group, or other fields that do not belong on a prescription pad.

## Commercial multi-tenant next step

The present upgrade gives each login a dynamic doctor/clinic profile. Before a
clinic with several doctors uses the product, introduce explicit
`organizations`, `organization_members`, `organization_doctors`, branch
locations, and letterheads. Scope every patient and prescription query to the
active organization. The app already snapshots branding on each prescription,
so later profile/logo changes do not rewrite historical records.

Demo or unconfirmed profiles should be visibly marked Draft / Unverified and
must not issue production prescriptions until the doctor and clinic approve the
identity and branding.
