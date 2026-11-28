# Extra fixture PDFs

Same format as the provided fixtures (Courier 10, one page unless noted). Upload them from the UI to try the cases below. "v2"/"v3" files are meant to be uploaded as a **new version** of the document named before them.

| File | Upload as | What it tests | Expected |
| --- | --- | --- | --- |
| `invoice-002.pdf` | new invoice | a different vendor and layout of line items | HPS-11320, 2025-10-02, due 2025-11-01, HARBOR PRINT & SIGNAGE CO., $2,663.49 |
| `invoice-002.v2.pdf` | v2 of invoice-002 | a credit line changes only the total | total $2,589.08 changed; the other 4 carry over |
| `invoice-001.v3.pdf` | v3 of the seeded invoice (after v2) | vendor renamed, due date moved again | vendor MERIDIAN WORKSPACE SUPPLIES LLC and due 2025-12-13 changed; the vendor correction from v1 must **not** carry over; total $6,126.45 unchanged |
| `invoice-003-no-due-date.pdf` | new invoice | "Due on receipt" with no date | `due_date` should be a gap, not a guessed date; total $1,156.86 |
| `invoice-004-two-pages.pdf` | new invoice | two pages, total on page 2, a subtotal and a previous balance nearby | total $20,348.72 (not $18,733.00 or $4,210.00), due 2025-12-03 |
| `lease-excerpt-002.pdf` | new lease | different tenant and term | Marcus Lindqvist, $1,875.00 rent, $1,875.00 deposit, 2025-06-15, 12 months |
| `lease-excerpt-002.v2.pdf` | v2 of lease-excerpt-002 | rent amendment | rent $1,950.00 changed; the other 4 carry over |
| `lease-excerpt-003-tricky.pdf` | new lease | two tenants, parking add-on and a pet deposit next to the real figures | tenant "Priya Raman and Tomas Okoro", rent $2,980.00 (not $3,130 or $150), deposit $2,980.00 (not $500), 2026-01-01, 18 months |
| `market-report-excerpt-002.pdf` | new market report | Q4 edition that does state median household income | Q4 2025, 3.9%, $2,010, 4.1%, median income $87,400 (no gap) |
| `market-report-excerpt-001.v2.pdf` | v2 of the seeded market report | corrected vacancy rate | vacancy 4.4 changed; quarter, area, rent and growth carry over; median income still a gap |

Two things worth watching:

- `market-report-excerpt-001.v2.pdf` mentions "4.2%" in its correction note. A model that quotes that sentence for `vacancy_rate` should fail the evidence check.
- In `invoice-001.v3.pdf` the old vendor name still appears in the note ("Meridian Office Supplies LLC now trades as..."), but in different casing from the v1 quote. The vendor value itself changed, so it should come back for review either way.
