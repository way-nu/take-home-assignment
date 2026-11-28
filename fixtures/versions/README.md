# Version test files

Upload these as **new versions** (Upload new version on the document's page), in order, after reviewing everything on the version before. Each version is compared with the one before it. Only the fields listed as changed should come back as pending; everything else should be carried over with its review.

Verified against the running stack with Gemini on 2026-11-28.

## Invoice (`doc-invoice-001`), after the provided `invoice-001.v2.pdf`

| File | What changed in the PDF | Fields that should come back | Carried over |
| --- | --- | --- | --- |
| `invoice-001/invoice-001.v3.pdf` | Line items reordered, payment terms text and note reworded. No field values changed. | none | all 5 |
| `invoice-001/invoice-001.v4.pdf` | Invoice number reissued: INV-2025-0847 to INV-2025-0847-R1 | invoice_number | 4 |
| `invoice-001/invoice-001.v5.pdf` | Vendor renamed to MERIDIAN WORKSPACE SUPPLIES LLC; due date 2025-11-13 to 2025-12-13 | vendor_name, due_date | 3 |
| `invoice-001/invoice-001.v6.pdf` | Due date line removed ("Due on receipt"); expedited shipping added, total $6,126.45 to $6,289.39 | due_date (becomes a gap), total_amount | 3 |

## Lease (`doc-lease-001`), after the seeded v1

| File | What changed in the PDF | Fields that should come back | Carried over |
| --- | --- | --- | --- |
| `lease-excerpt-001/lease-excerpt-001.v2.pdf` | Monthly rent $2,350.00 to $2,450.00 | monthly_rent | 4 |
| `lease-excerpt-001/lease-excerpt-001.v3.pdf` | Utilities clause rewritten. No field values changed. | none | all 5 |
| `lease-excerpt-001/lease-excerpt-001.v4.pdf` | Co-tenant added ("Dana Okafor and Lee Okafor"); term 24 to 36 months | tenant_name, term_months | 3 |
| `lease-excerpt-001/lease-excerpt-001.v5.pdf` | Deposit $3,525.00 to $4,700.00; start March 1 to April 1, 2025 | security_deposit, lease_start | 3 |

## Market report (`doc-report-001`), after the seeded v1

| File | What changed in the PDF | Fields that should come back | Carried over |
| --- | --- | --- | --- |
| `market-report-excerpt-001/market-report-excerpt-001.v2.pdf` | Vacancy rate 4.2% to 4.4% | vacancy_rate | 5 |
| `market-report-excerpt-001/market-report-excerpt-001.v3.pdf` | New DEMOGRAPHICS paragraph: median household income $84,200 | median_household_income (gap becomes a value) | 5 |
| `market-report-excerpt-001/market-report-excerpt-001.v4.pdf` | 1BR rent $1,985 to $2,005; YoY growth 3.8% to 4.8% | average_rent_1br, year_over_year_rent_growth | 4 |
| `market-report-excerpt-001/market-report-excerpt-001.v5.pdf` | Market area renamed "Greater Eastport-Harborview Submarket" | market_area | 5 |

In the verification run, Gemini once quoted the v2 vacancy sentence in a way that didn't match the text, so v2 showed `vacancy_rate` as a gap (`EVIDENCE_NOT_FOUND`) instead of 4.4. That's the evidence check doing its job. Correct it to 4.4 by hand, or upload v2 again.
