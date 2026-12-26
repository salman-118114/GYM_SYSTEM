# Design decisions
## The website
- Direction set by the user (27 December 2026): cinematic and smooth, at the level of CRED and Apple, but its own idea. The earlier shopfront page was rejected.
- Story: the gym's name is cast into a weight plate. Scrolling turns the plate to face you and takes you through its hole into the gym's own app. Then why it exists, one day (5:45 am to 10 pm, the light changes with the hour), the paper register becoming the app, four styles, the two plans, what Premium does, and the plate again.
- Near-black hall, one light, and the visitor's colour as the only colour. Archivo wide at 640. Colour choices are small plates. Heavy, slow easing (`--out`); nothing bounces.
- `plate.ts` makes the 3D plate in code. `motion.ts` is the only scroll loop. The scroll scenes sit inside one CSS block for "motion allowed and scripts on"; without it the page still reads top to bottom.
- Three plans since 27 Dec 2026: Basic, Premium and Custom (an app built for one gym, priced and dated per gym in writing). Custom is planned on a call, so the page gives examples, never a fixed list or date.
- Prices (27 Dec 2026): Basic and Premium only, from `PRICES` in `lib/brand.ts`. Benefits lead and the price sits small under them, yearly first, always with the full yearly amount, the monthly price and the setup fee. Custom shows no price.
- No reviews or customer numbers until they are real. Premium is explained in full and never says "Coming soon": gyms book it, pay, and we set it up. Never promise a number of days, because WhatsApp and Razorpay checks take their own time. WhatsApp and Razorpay charges are the gym's own. We don't offer gym websites in any plan.
## The app
- Phone first. The owner should understand the day in 10 seconds. Phone: Today, Members, a plus button, Dues, More. Computer: every page in the side menu.
- "Find anyone" (plus button or Ctrl+K) does the everyday jobs from any screen: check in, collect, renew, open.
- One motif: the plate. A ring around each member empties as their plan runs out, and plate lines sit on the accent slab. Don't add a second motif.
- Motion is heavy and settles without bouncing (`--out`). Numbers roll, highlights glide, sheets slide in and out. All of it is off under reduced motion.
- No loading skeletons inside the app (27 Dec 2026): pages are ready in under 50 ms and a skeleton held them back 300 ms. The menu highlight moves on tap; a thin line shows only on a slow connection.
- Buttons say what they will do, with the amount: "Collect ₹6,000", "Save ₹2,000 payment".
- A gym with no members sees three guided steps, never a page of zeros.
- Four styles (iron, studio, power, night) and any colour. `lib/theme.ts` works out readable text colours; use `--accent-text` for text and lines, `--accent` with `--on-accent` for fills.
- Green, amber and red always mean active, needs attention and overdue or ended, always with words. Gate result colours are the same for every gym.
- The gate shows a first name only and never says why someone must see the desk. No door lock.
- No plan is preselected when adding a member. Discounts need a reason, not approval. Payments can't be undone.
- Cash closing asks for the count before showing the expected amount.
- Front desk mode hides profit, reports and settings behind the owner PIN, checked on the server. Staff logins are Premium only, and only the owner clears a scan alert.
- After the trial everything is view only, and downloads still work.
- Freezing (27 Dec 2026): days away are added to the end date, up to a limit the owner sets. A frozen member who scans is let in and the freeze ends by itself, so staff have nothing to undo.
- Personal training stays hidden until the owner adds a trainer. It has its own end date and never opens the gate.
- After a payment the same sheet offers the receipt: send, open or skip. A gym with a GST number gives a tax bill for each sale and a plain receipt for a balance. Receipts are dark ink on white in every style.
- Enquiries close by themselves when someone joins with the same number.
- `.text` is the text field style. Don't use it for messages.
