# Racklane

One app for many small gyms. Each gym registers, gets the app in its own name, logo and colours, and sees only its own records.

## Run it on your computer

Needs Node 22 or newer, and Docker.

1. `npm install`
2. Copy `.env.example` to `.env` and fill it in.
3. `npm run db`, then `npm run migrate`
4. `npm run dev`, then open http://localhost:4173

`npm run sample` makes an example gym with two months of made-up history. `npm test` runs the tests.

## Where things are

| Part | Place |
| --- | --- |
| Product name, trial days | `lib/brand.ts` |
| Website | `app/(site)` |
| Registration | `app/register` |
| The gym's app | `app/g/[slug]/app` |
| Gate, member pass, receipts | `app/gate`, `app/p`, `app/r` |
| Admin panel | `app/admin` |
| Money, members and check-in rules | `lib/store.ts`, `lib/rules.ts` |
| Receipts and GST bills | `lib/bills.ts` |
| Enquiries | `lib/enquiries.ts` |
| Accounts, trials and plans | `lib/accounts.ts` |
| Database | `db` (add a new numbered `.sql` file for each change; never edit an old one) |

Putting it on the server: see [DEPLOY.md](DEPLOY.md).
