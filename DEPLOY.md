# Invoicing area: setup and deploy

The site now has a private invoicing area at **https://iamqasimali.dev/admin**. Only one account (yours) can sign in and see anything. It keeps your customers, your invoices with their line items, a dashboard of what's owed and overdue, and prints each invoice or saves it as a PDF from the browser. It never sends emails or invoices to anyone.

It takes about 15 minutes to set up, all on free tiers. Nothing works until steps 1 to 5 are done; until then `/admin` just says it isn't set up.

## How it fits together

| Part | What it is |
| --- | --- |
| Page | `admin.html`, a separate entry in the same Vite build. Its code and the Supabase library load only at `/admin`, never on the portfolio pages. Inside it, pages use `#/` addresses, so Netlify needs no redirects. |
| Sign-in | Supabase Auth, email and password, with forgot and reset password. Sign-ups are switched off and an allow-list table names the one account that may use it. Idle sessions sign out after 30 minutes. |
| Data | Supabase Postgres (free tier). Every table has row-level security: a row can be read or changed only by its owner, and only if that owner is on the allow-list. Anonymous visitors get nothing. |
| Secrets | None in the repo. The two values the browser needs (project URL and anon key) are public by design and go in Netlify environment variables. The database is protected by the sign-in and the security rules, not by hiding the key. |
| Headers | `public/_headers` makes `/admin` never cached, never indexed, never framed, and allowed to talk only to this site and `*.supabase.co`. |

**Why `/admin` on the main site and not a separate private repo on a subdomain:** you asked for it on your website, and this way there's no new repo, no second Netlify site and no DNS change. The repo is public, so the code is visible, but no secret or customer data is in it; all data lives in Supabase behind the sign-in and the security rules (tested in `supabase/tests/rls.test.ts`). If you'd rather have it on `invoices.iamqasimali.dev`, see the last section.

## 1. Create the Supabase project

1. Sign in at supabase.com and create a new project (the free plan is enough). Pick a region near you, such as Mumbai or Singapore, and save the database password in your password manager.
2. Wait for the project to finish starting.

## 2. Create the tables and security rules

1. In the project, open **SQL Editor**, start a new query, paste the whole of `supabase/migrations/0001_invoicing.sql`, and run it.
2. It is safe to run again later; it doesn't delete data.

## 3. Switch off sign-ups

In **Authentication → Sign In / Providers** (the name can vary a little), turn off **Allow new users to sign up**. Keep the **Email** provider on.

Even if this were left on, a stranger who signed up would see and change nothing, because of the allow-list. Turning it off means they can't make an account at all.

## 3b. Allow the password-reset link to come back to the site

In **Authentication → URL Configuration**:

1. Set **Site URL** to `https://iamqasimali.dev/admin`.
2. Under **Redirect URLs**, add `https://iamqasimali.dev/admin`. For local work, also add `http://localhost:5173/admin.html`.

Without this, the link in a "reset your password" email sends you to Supabase's default address instead of back to `/admin`.

## 4. Create your account and allow it

1. In **Authentication → Users**, choose **Add user → Create new user**. Enter your email and a long password from your password manager, and tick **Auto Confirm User**.
2. Back in **SQL Editor**, run this with your email:

   ```sql
   insert into public.allowed_users (user_id)
   select id from auth.users where email = 'you@example.com';
   ```

   It should say 1 row was inserted. Only the SQL editor can change this table; the website can't.

## 5. Add the two values to Netlify and deploy

1. In Supabase, open **Project Settings → API** (or **API Keys**). Copy the **Project URL** and the **anon public** key (newer projects call it the **publishable** key, starting `sb_publishable_`; either works).
   - Never use the `service_role` or secret key here. It bypasses every security rule.
2. In Netlify, open the site, then **Site configuration → Environment variables**, and add:

   | Key | Value |
   | --- | --- |
   | `VITE_SUPABASE_URL` | the Project URL, like `https://abcdefgh.supabase.co` |
   | `VITE_SUPABASE_ANON_KEY` | the anon or publishable key |

3. Merge the pull request (or trigger a new deploy if it's already merged). Vite reads these at build time, so a deploy is needed after adding them.

## 6. First use

1. Open https://iamqasimali.dev/admin and sign in.
2. Open **Your details** and fill in your name, address, email, payment details (for example Payoneer, Wise or bank details) and invoice prefix. These print on every invoice.
3. Add a customer, then **New invoice**. Numbers follow `PREFIX-YEAR-001`.
4. On an invoice, **Print or save PDF** opens the print dialog; choose **Save as PDF**. The file is named after the invoice number.
5. **Mark as sent** and **Mark as paid** only change the status here. Nothing is emailed. A sent invoice past its due date shows as **Overdue** on its own.

## Things to know

- **Free-tier pause:** Supabase pauses free projects after about a week with no activity. Your data is kept; open the project in Supabase and restore it. Signing in to `/admin` now and then keeps it awake.
- **Backups:** check what your Supabase plan includes. You can always download any table as CSV from the **Table Editor**.
- **Currencies:** USD, PKR, EUR, GBP, AED, SAR, CAD and AUD. Totals on the dashboard stay split by currency, because PKR and USD can't be added together. Amounts are stored in paisa or cents, as whole numbers, so nothing gets rounded wrongly.
- **Forgot password:** on the sign-in page, choose **Forgot your password?** and enter your email. The reset link works only in the browser where you asked for it, and only once. After you choose a new password, every other browser signed in to your account is signed out. The page gives the same answer for any email, so nobody can use it to find out which emails have an account.
- **Reset emails:** Supabase's built-in mailer sends only a few emails an hour. If a reset email doesn't arrive, wait a little and try once more, or change your password in **Authentication → Users** in Supabase.
- **Signing out:** **Sign out** is at the top right. You're also signed out after 30 minutes without clicks or typing, and if your session ends for any other reason, the sign-in page says so.

## Working on it locally

```bash
cp .env.example .env.local   # then put your Supabase URL and anon key in it
npm install
npm run dev                  # open http://localhost:5173/admin.html
npm test                     # invoice maths plus the database security rules
npm run build
```

`npm test` runs the real SQL file in an in-memory Postgres (PGlite) and checks that anonymous visitors and signed-in strangers can't read or write anything, that nobody can add themselves to the allow-list, and that amounts, statuses and dates are checked.

## Optional: use invoices.iamqasimali.dev instead

Only if you want the shorter address. In Netlify, add `invoices.iamqasimali.dev` as a domain alias of this site (Netlify shows the DNS record to add), then add this line at the top of `public/_redirects`:

```
https://invoices.iamqasimali.dev/*  https://iamqasimali.dev/admin  301!
```

Nothing else changes, and the sign-in and data stay the same.
