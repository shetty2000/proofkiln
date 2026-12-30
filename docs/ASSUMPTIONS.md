# Assumptions

> Setup and hosting steps are in [SETUP_GUIDE.md](SETUP_GUIDE.md).

Where the PRD is silent, this is what was decided and why.

## Business rules

- **"MTB Boards"** is not defined. It is read as number boards for mountain-bike races.
- **Checkout is simulated.** It asks for no card details and says so on screen. `payOrder()` in `services/orders.ts` is the single place to connect Stripe or another gateway.
- **Starting prices, tax, sizes and bleed** were chosen for the catalogue because the PRD gives none. All are edited in the console. The currency starts as GBP with 20% VAT, because the PRD speaks of VAT and Xero.
- **JPG** is accepted for pictures placed inside a design, besides the PDF, SVG, AI and PNG the PRD asks for.
- **Prices are entered net** and shown with tax included. Tax is worked out per order line, half a penny rounding up.
- **Price** is base per piece, plus area times material rate, plus options. Volume discounts apply to the run, not to setup. The PRD's example floor of 100 units is the first house threshold.
- **Quote** is an order that has been created but not paid. There are no manual quotes, as the PRD asks.
- **Proofs are per item.** An order enters production when every item is approved.
- **Staff send the proof.** It is not automatic, so someone looks at each job first.
- **Only the customer can approve.** An administrator cannot approve on their behalf.
- **CSV rows are pieces.** Quantity equals the number of valid rows. Rows with errors are skipped and listed.
- **Reorder** uses the approved artwork, today's rules and today's price, and goes through checkout.

## Technical

- Print files are RGB. Converting to CMYK needs your printer's colour profile and is left to the RIP.
- The PDF is one piece per file. Nesting several on a sheet is not included.
- Only the first page of an uploaded PDF is used. AI files must be saved with "Create PDF Compatible File"; older ones are refused with an explanation.
- An uploaded PDF stays vector in the print PDF. A PDF or SVG placed as a picture inside a design is converted to pixels at print resolution.
- The artwork fonts cover Latin alphabets. Text a font cannot draw, such as Devanagari, is refused, not printed as boxes.
- Interface components follow the shadcn/ui pattern on Radix UI.
- Currencies must have two decimal places.
- Times are shown in UTC.
- Default Supabase sign-up emails come from Supabase. Order and proof emails come from this app.
