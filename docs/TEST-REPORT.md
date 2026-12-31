# Test report

Generated 2026-12-31 12:25 UTC by `npm run test:report` from the latest runs.

**101 of 101 automated tests passed** (72 unit, component and integration; 29 in a real browser against a production build).

## The 30 mandatory cases

| # | Test | Expected | Actual | Result |
|---|---|---|---|---|
| 1 | Customer registration | Account is created, weak passwords refused | 1 of 1 related tests passed | Pass |
| 2 | Customer login | Correct details work, wrong ones get one neutral message | 2 of 2 related tests passed | Pass |
| 3 | Administrator authorization | Only administrators reach the console and its API | 1 of 1 related tests passed | Pass |
| 4 | Unauthorized access prevention | Visitors get 401, other customers' records read as missing | 5 of 5 related tests passed | Pass |
| 5 | Product configuration | Valid input accepted, every limit enforced | 13 of 13 related tests passed | Pass |
| 6 | Dynamic pricing | Price follows product, size, material, options and quantity | 4 of 4 related tests passed | Pass |
| 7 | Volume discount calculations | Discount starts exactly at its threshold | 1 of 1 related tests passed | Pass |
| 8 | Tax calculations | Uses the configured rate, always adds up | 2 of 2 related tests passed | Pass |
| 9 | Artwork editing | Add, edit, move, rotate, duplicate, reorder, delete, undo, redo | 1 of 1 related tests passed | Pass |
| 10 | Print-area constraints | Nothing can be moved or saved outside the print area | 16 of 16 related tests passed | Pass |
| 11 | Design saving | Saved, reloaded, versioned | 1 of 1 related tests passed | Pass |
| 12 | Artwork upload validation | Judged by content; scripts and fakes refused | 4 of 4 related tests passed | Pass |
| 13 | PDF generation | Right trim size, reopened and checked | 2 of 2 related tests passed | Pass |
| 14 | PNG generation | Right pixel size and dpi | 1 of 1 related tests passed | Pass |
| 15 | CSV import | Columns detected, bad files explained | 2 of 2 related tests passed | Pass |
| 16 | CSV variable-data merge | One file per valid row, failures isolated | 3 of 3 related tests passed | Pass |
| 17 | Text fitting | Tightens, shrinks, flags overflow | 8 of 8 related tests passed | Pass |
| 18 | Proof versioning | v1 kept when v2 is issued | 3 of 3 related tests passed | Pass |
| 19 | Approval history | Cannot be edited or deleted | 1 of 1 related tests passed | Pass |
| 20 | Production unlock after approval | Refused before approval by app and database | 2 of 2 related tests passed | Pass |
| 21 | Mock payment success | Order confirmed, invoice issued | 2 of 2 related tests passed | Pass |
| 22 | Mock payment failure | Order kept, retry works | 2 of 2 related tests passed | Pass |
| 23 | Order creation | Snapshot stored, stale totals refused | 2 of 2 related tests passed | Pass |
| 24 | Customer order history | Order listed with its status | 1 of 1 related tests passed | Pass |
| 25 | One-click reorder | Approved artwork, today's price | 3 of 3 related tests passed | Pass |
| 26 | Admin production pipeline | One stage at a time, in order | 2 of 2 related tests passed | Pass |
| 27 | Production file downloads | Administrators only | 5 of 5 related tests passed | Pass |
| 28 | Reports | Totals match orders, payments marked simulated | 2 of 2 related tests passed | Pass |
| 29 | Responsive mobile interface | No sideways scroll; menu and studio work by touch | 3 of 3 related tests passed | Pass |
| 30 | Error handling | Clear messages, correct status codes | 3 of 3 related tests passed | Pass |

## Known limits of this testing

- **A real Supabase project has not been tested.** The integration suite was also run on a real PostgreSQL 16 server, and the full browser journey was run in Supabase mode with `tests/supabase-stub.mjs` standing in for Supabase's login and storage APIs. Follow the checks at the end of `docs/SETUP_GUIDE.md` on your own project.
- **Vercel has not been tested.** The production build was run with `next start`, and the server bundle was measured at about 122 MB.
- Email sending through Resend has not been tested with a real key.
- Browser tests run in Chromium only. Safari and Firefox have not been checked.
- Print files were checked by size, resolution and structure, and by eye. No press or RIP has run them.

## Every test

- Pass: shaped products > opens every template inside the print area, with no text on top of other text
- Pass: shaped products > lets a stamp made for a rectangle be edited after it becomes round
- Pass: shaped products > makes text smaller and larger by the size asked for, up to the edge
- Pass: shaped products > refuses to order a studio design on a shape it was not made for
- Pass: checkout with simulated payment > refuses an empty basket and a stale total
- Pass: checkout with simulated payment > records failure, cancellation, retry and success, and only success confirms the order
- Pass: checkout with simulated payment > makes one order from one basket, however often checkout is pressed
- Pass: checkout with simulated payment > needs artwork before an item can enter the basket
- Pass: proofs, approval gate and production > runs quote to completed with a revision, keeping every version
- Pass: proofs, approval gate and production > accepts a revised upload as the next proof version
- Pass: CSV variable data > merges good rows, isolates bad ones and packages the result
- Pass: CSV variable data > rejects files it cannot trust
- Pass: reorder > uses the approved artwork and today's price
- Pass: reorder > explains when a product has been withdrawn
- Pass: invoices, reports and export > produces a clearly labelled invoice and matching totals
- Pass: customer isolation > hides other customers' records and all production files
- Pass: customer isolation > gives customers no way to write privileged data, even with direct SQL as their role
- Pass: customer isolation > locks a suspended customer out of profile writes
- Pass: customer isolation > keeps storage paths inside their bucket
- Pass: load > takes simultaneous uploads without mixing them up
- Pass: load > lets only one of several simultaneous payments through
- Pass: load > generates a 300-row list in resumable batches
- Pass: price calculator > updates as options change and shows field errors instead of a wrong price
- Pass: status display > marks the current stage for assistive technology
- Pass: status display > says plainly that an email was not sent
- Pass: pricing > prices by product, area, material and quantity
- Pass: pricing > applies volume discounts at the exact threshold, to the run and not to setup
- Pass: pricing > handles every kind of option charge
- Pass: pricing > enforces a minimum order
- Pass: pricing > keeps fractions of a penny per unit and always adds up
- Pass: pricing > rounds half up
- Pass: pricing > calculates tax from the configured rate
- Pass: configuration rules > accepts a valid configuration and swaps limits for portrait
- Pass: configuration rules > rejects {"width":301}
- Pass: configuration rules > rejects {"height":5}
- Pass: configuration rules > rejects {"width":100.5,"height":50}
- Pass: configuration rules > rejects {"quantity":7,"height":50}
- Pass: configuration rules > rejects {"quantity":12,"height":50}
- Pass: configuration rules > rejects {"quantity":null,"height":50}
- Pass: configuration rules > rejects {"materialId":"zz","height":50}
- Pass: configuration rules > rejects {"options":{"finish":"gold"},"height":50}
- Pass: configuration rules > rejects {"options":{"finish":"none","hack":"1"},"height":50}
- Pass: configuration rules > rejects {"width":60,"height":90}
- Pass: configuration rules > survives a round trip through the URL
- Pass: text fitting > uses the maximum size when there is room
- Pass: text fitting > shrinks long text until it fits, both ways
- Pass: text fitting > tightens tracking before it shrinks
- Pass: text fitting > opens tracking to fill space, up to the limit
- Pass: text fitting > flags text that cannot fit at the minimum size
- Pass: text fitting > does not shrink when the rule forbids it
- Pass: text fitting > reports characters the font cannot draw
- Pass: text fitting > converts points to millimetres
- Pass: print area > knows inside from outside
- Pass: print area > takes rotation into account
- Pass: print area > follows shaped outlines, not just the rectangle
- Pass: print area > pushes a stray box back inside a rect
- Pass: print area > pushes a stray box back inside a rounded
- Pass: print area > pushes a stray box back inside a ellipse
- Pass: print area > pushes a stray box back inside a plate
- Pass: print area > refuses a box that is simply too big
- Pass: artwork validation > passes an untouched template, including art that runs into the bleed
- Pass: artwork validation > blocks elements outside the print area
- Pass: artwork validation > does not let a customer element pose as template art to escape the print area
- Pass: artwork validation > blocks empty, unprintable and overflowing text
- Pass: artwork validation > blocks free text whose claimed size is not its real size
- Pass: artwork validation > refits to a new size, keeps the wording and stays valid
- Pass: uploads > goes by content, not by name
- Pass: uploads > refuses active or external SVG
- Pass: uploads > places finished artwork on the bleed, the trim, or fitted
- Pass: small safety nets > names output files predictably
- Pass: small safety nets > only redirects within the site
- Pass: small safety nets > sanitises report ranges
- Pass: browser (desktop) > visitors are sent to log in, and APIs answer 401
- Pass: browser (desktop) > customers cannot open the console or any admin API
- Pass: browser (desktop) > cross-site writes, bad bodies and wrong passwords are refused
- Pass: browser (desktop) > the server prices for itself and ignores the browser
- Pass: browser (desktop) > a forgotten password can be reset once
- Pass: browser (desktop) > changing a password needs the current one and logs other devices out
- Pass: browser (desktop) > an administrator can change a price, add a product and suspend a customer
- Pass: browser (desktop) > the login page explains what happened to an email link
- Pass: browser (desktop) > a typed password can be shown and hidden
- Pass: browser (desktop) > the homepage piece redraws as you type and carries the wording into the studio
- Pass: browser (desktop) > every division and product picture on the homepage loads
- Pass: browser (desktop) > the main button on a product without artwork opens the studio
- Pass: browser (desktop) > the product picture follows size, orientation, material and shape
- Pass: browser (desktop) > the homepage makes one product after another and can be controlled
- Pass: browser (desktop) > the menu follows the homepage section being read
- Pass: browser (desktop) > a visitor configures a product and sees the price change
- Pass: browser (desktop) > designs in the studio before signing up, and keeps the design through registration
- Pass: browser (desktop) > the canvas edits, undoes, and will not let artwork leave the print area
- Pass: browser (desktop) > checks out, survives a declined test payment, and pays
- Pass: browser (desktop) > the studio sends a proof, the customer asks for changes, then approves v2
- Pass: browser (desktop) > production generates, downloads and completes the job
- Pass: browser (desktop) > the customer reorders in one click
- Pass: browser (desktop) > a CSV list becomes one file per runner
- Pass: browser (desktop) > a round stamp opens ready to edit, and its font and size can be changed
- Pass: browser (desktop) > a loading sign shows from the click until the next page is there
- Pass: browser (desktop) > finished PDF and AI artwork is opened, checked and previewed; unreadable files are explained
- Pass: browser (mobile) > no page scrolls sideways on a phone
- Pass: browser (mobile) > table columns can be read on a phone without scrolling sideways
- Pass: browser (mobile) > the menu and the studio work by touch
