# Project: OurFilm — QR-code disposable camera for events

> Product name: **OurFilm**. Domain: `ourfilm.app`. (Earlier working names "Fomio", "Moments" and "Pillanatok" are deprecated — never use them in code or copy.)
>
> Hungarian suffixes attach directly: **az** OurFilm (vowel-initial, so `az` not `a`), OurFilm**mel** (instrumental, assimilating like _filmmel_).

## Read this first

OurFilm is a **private digital disposable camera**. A host creates one camera per
event; guests scan a QR code or open a link, give a name, and get a **fixed roll
of shots** — **no app, no account**. The camera works only inside a capture
window, and the host decides when the photos are "developed": instantly, at the
end of the event, or at a chosen later moment.

There is no preview and no retake. You press the shutter and find out later what
you got — that is the format, not an omission.

**Phase: bilingual production hardening.** The disposable-camera product, host
dashboard, guest capture flow, private storage and Stripe test checkout exist.
Changes must preserve the real event flow and its security boundaries; this is
no longer a marketing-only prototype.

**Language:** English and Hungarian are live product locales. Public routes are
locale-prefixed. Two audiences, two sources, and neither is the event:

- **Guests** see `/e/<slug>` in their own phone's language, decided exactly
  like `/`: a saved switcher choice, then `Accept-Language`, then English
  (`rootLocale` in `apps/web/lib/locale-preference.ts`). Guest URLs no longer
  carry `?lang`; the one printed on older QR codes is ignored.
- **Hosts** read and receive everything in their profile language
  (`profiles.locale`, `apps/web/lib/host-locale.ts`): host screens, all host
  mail and Stripe's page. It is set at signup from the language they signed up
  in, filled in by the sign-in callback for Google accounts, and changed on
  `/host/account`. Before an account exists (onboarding, login, auth mail) the
  page's `?lang` decides.

`events.locale` is still written and no longer read, except as the fallback
for a host whose profile has no language on record. Dropping the column is a
separate change.
Code, comments, commit messages, and this doc stay in English.

**Mobile-first, always.** Guests arrive almost exclusively on phones via QR or a shared link. Design and test at 390px width before anything else.

## Before you say a task is done

```bash
pnpm verify   # typecheck + lint + unit tests + build. Must pass. Offline.
pnpm format   # Prettier; run after writing files
```

`pnpm test:db` is **not** part of `verify`, and runs **only against a local
Supabase stack** — never the linked project, which holds real customers' events:

```bash
pnpm supabase start     # once per machine (Docker)
pnpm supabase db reset  # apply migrations locally
pnpm test:db            # takes its credentials from the local stack
```

Run it after touching any migration, RPC or policy. The properties it checks —
a row lock holding under concurrent requests, an RLS policy refusing a real anon
key — need a real Postgres and a real PostgREST, and a local stack is both.

It used to run against the linked project, and that is now refused twice over.
`scripts/test-db.mjs` reads the credentials from `supabase status` and never
falls back to anything, and `apps/web/tests/db/local-only.ts` aborts on a non-loopback
URL before a client is constructed — so running vitest directly cannot reach
production either. The suite writes throwaway users, events, participants and
photos and cleans up in a `finally`, which an interrupt or a thrown fixture
skips; against production those rows would stay.

Never use npm or yarn — this project is **pnpm**. Never re-add `typescript.ignoreBuildErrors` to `apps/web/next.config.mjs`; it was removed deliberately so type errors actually fail the build.

## Repository layout

The repository is a pnpm workspace, and the root is **not** the Next app.

```
apps/web/        the Next.js app — app/, components/, lib/, content/, public/,
                 tests/, its configs, and the operator scripts that import lib/
supabase/        migrations, config.toml, email templates — infrastructure both
                 the web app and the Phase 2 export worker depend on
scripts/         test-db.mjs and check-supabase-types.mjs, which drive the
                 Supabase CLI and so live beside supabase/
packages/        empty until the export worker needs a shared module
```

Every command in this document runs from the **root**: `pnpm verify`,
`pnpm test`, `pnpm seed`, `pnpm grant`, `pnpm takedown` and the rest forward
to `apps/web` with `--filter web`, and `pnpm supabase`, `pnpm test:db`,
`pnpm types:gen` and `pnpm format` run at the root because what they touch is
at the root. `apps/web/.env.local` is where the app's environment lives —
Next reads it from the app directory, and the operator scripts run from there
— so there is no `.env.local` at the root. On Vercel the project's **Root
Directory** is `apps/web`; `apps/web/vercel.json` is what pins `fra1`.

Import paths inside `apps/web` are unchanged: `@/*` resolves from the package,
so `@/lib/...` still means `apps/web/lib/...`. File paths in this document are
written from the repository root.

## Skills — load these instead of re-deriving conventions

Project skills live in `.cursor/skills/`. Read the relevant one _before_ writing code in that area:

| Skill              | Load when                                                                                                    |
| ------------------ | ------------------------------------------------------------------------------------------------------------ |
| `ourfilm-ui`       | Building or restyling any page, component or email (the landing look, tokens, class modules, Hungarian copy) |
| `ourfilm-supabase` | Touching the database, migrations, RLS, storage buckets, or auth                                             |
| `ourfilm-upload`   | Working on the photo upload pipeline (HEIC, compression, direct-to-Storage)                                  |

## Tech stack

- **Next.js 16** (App Router, Turbopack), **React 19**, TypeScript strict
- **pnpm**; hosted on **Vercel**
- **Supabase** — Postgres + Storage + Auth, installed and connected (`@supabase/supabase-js`, `@supabase/ssr`). The CLI is a devDependency: `pnpm supabase …`
- **Tailwind CSS v4** — CSS-based config via `@theme` in `apps/web/app/globals.css`. There is **no `tailwind.config.js`**; don't create one
- **shadcn/ui** (`apps/web/components.json`, style `base-nova`) on `@base-ui/react`; `lucide-react` icons
- **qrcode.react** for QR generation
- ESLint (flat config, `apps/web/eslint.config.mjs`) + Prettier (`.prettierrc.json`, no semicolons, single quotes, Tailwind class sorting)

### Local env

`apps/web/.env.local` is gitignored and **must never be committed**. It is maintained **by hand**. Supabase needs three keys:

```bash
NEXT_PUBLIC_SUPABASE_URL=       # Supabase dashboard → Project Settings → API Keys
NEXT_PUBLIC_SUPABASE_ANON_KEY=  # the anon / public key
SUPABASE_SERVICE_ROLE_KEY=      # service_role; server-only, Stripe webhook
```

Product analytics is one public key, and the app runs without it:

```bash
NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN=        # phc_… from the EU project; unset = PostHog never loads
NEXT_PUBLIC_OURFILM_ENV=development       # development | preview | production; label on every browser event
```

Abuse and storage emergency controls are server-only:

```bash
OURFILM_UPLOADS_DISABLED=false          # true pauses all new reservations
OURFILM_EVENT_STORAGE_LIMIT_BYTES=      # optional positive per-event master-byte cap
RESEND_API_KEY=                         # auth, legal request, album-ready and host event emails
LEGAL_EMAIL_FROM=                       # optional sender override
SEND_EMAIL_HOOK_SECRET=                 # Supabase Send Email Hook signature
AUTH_EMAIL_FROM=                        # optional auth sender override
OURFILM_EVENT_EMAILS=false              # true lets the sweep send host event mail
```

`OURFILM_EVENT_EMAILS` is the rollout switch for the three host lifecycle
emails, the same shape as `OURFILM_EXPORT_WORKER` and `OURFILM_HU_DIRECT`.
Off, `/api/event-emails/sweep` claims nothing and sends nothing, which is how
previews and dev machines stay silent while sharing a production-shaped cron.
It is the one env variable whose absence is invisible from the app: nothing in
the UI changes, so the only signal is the `event_email_sweep` telemetry
carrying `skipped`. See `docs/event-emails.md`.

Payments add four more, all server-only — Checkout is a redirect to Stripe's
hosted page, so the browser never needs a publishable key:

```bash
STRIPE_SECRET_KEY=              # sk_test_… while piloting
STRIPE_WEBHOOK_SECRET=          # whsec_…, from the endpoint or `stripe listen`
STRIPE_PRICE_EVENT=             # price_… for the one-time per-event purchase
STRIPE_PRICE_EVENT_USD=         # price_… for the USD version of that purchase
```

Purchases with a Hungarian billing address are sold directly rather than
through Managed Payments, so OurFilm issues their invoice. Three more
server-only variables, and without all three checkout for a `HU` billing
country says payment is not switched on — every other country is deliberately
unaffected:

```bash
BILLINGO_API_KEY=               # v3 "Olvasás, írás" key; a test-profile key is what test mode means
BILLINGO_BLOCK_ID=              # numeric, from GET /document-blocks on the same profile
BILLINGO_BANK_ACCOUNT_ID=       # numeric, from GET /bank-accounts on the same profile
BILLINGO_API_BASE_URL=          # optional; defaults to https://api.billingo.hu/v3
OURFILM_HU_DIRECT=false         # the cutover: false keeps HU on Managed Payments
```

`OURFILM_HU_DIRECT` is the switch, the same shape as `OURFILM_EXPORT_WORKER`
and for the same reason. Off, a Hungarian event settles through Managed
Payments exactly as it does today and needs no Billingo at all; on, it becomes
a direct sale OurFilm invoices. `apps/web/lib/settlement.ts` lists what has to
be true before flipping it — Apple Pay confirmed on HUF on a real device, an
invoice block whose prefix is fit to print, both Billingo ids on Production,
and a Terms of service URL on the live Stripe account. Flipping it back is
safe: `purchases.settlement` records what each sale actually was.

There is no separate Billingo sandbox host — the same base URL with a
test-profile key is test mode. The ids must come from the same profile as the
key, or document creation fails on a validation error that names neither.

The prepared album export (Phase 2 of `docs/public-cdn-and-export-worker.md`)
adds three, all server-only:

```bash
OURFILM_EXPORT_WORKER=false     # true routes albums over 20 photos to the worker; false streams them
EXPORT_WORKER_SECRET=           # shared with the Railway worker and the pg_cron sweep (via Vault)
SUPABASE_STORAGE_URL=           # optional; the direct storage hostname for the worker's uploads
```

`OURFILM_EXPORT_WORKER` is the cutover switch: off, a large album streams
through the function as before; on, it is queued for `apps/worker`. The same
`EXPORT_WORKER_SECRET` goes on Railway and into Supabase Vault as
`export_worker_secret`, beside `ourfilm_api_url` — without the two Vault
secrets the cron's HTTP sweep posts nothing.

**Stripe is live in production and in test mode locally.** All four are
filled in in `apps/web/.env.local` with test-mode values, so `stripeIsConfigured()` is
true and the billing card offers a test checkout on a dev machine. Since
1 September 2026 the same four names are set on Vercel **Production** with
live-mode values, and a live webhook endpoint at
`https://ourfilm.app/api/stripe/webhook` is enabled for the five event types
the handler knows. Preview has none of them, so previews still say payment is
not switched on — `stripeIsConfigured()` is what keeps that UI honest.

- `STRIPE_SECRET_KEY` in `apps/web/.env.local` is an **`sk_test_`** key. Production
  holds the live key; the two never meet.
- `STRIPE_PRICE_EVENT` is `price_1U6nve35IJWm7mht2mSfIVDO` — a test-mode
  one-time Price, 1290000 HUF minor units (12 900 Ft), on product
  `prod_V71zasJ11DOF1Y` ("OurFilm - korlátlan feltöltés egy eseményhez"). That
  product name is what a host reads on Stripe's hosted checkout page, so it is
  copy, not a label. Live mode needs its own Price; test and live objects
  never cross.
- `STRIPE_PRICE_EVENT_USD` is `price_1UAr8Y35IJWm7mhtF4tTDhTO` — the active,
  tax-inclusive test Price for 39 USD on the same product. A non-Hungarian
  billing country uses this Price; a Hungarian one uses `STRIPE_PRICE_EVENT`.
  The interface language picks neither (`eventPricingFor` in
  `apps/web/lib/billing-country.ts`).

  **List before you create.** A second product/price pair with the same
  12 900 Ft amount was created here by accident and archived again
  (`prod_V7oYzn5uXQ8vgH`); two active identical Prices is how an account ends
  up billing from the wrong one. `stripe products list` first.

- `STRIPE_WEBHOOK_SECRET` is the one `stripe listen --print-secret` prints for
  **this machine**. It is per-destination: a deployed endpoint has a different
  `whsec_`, taken from that endpoint in the dashboard. Copying this one to
  Vercel would fail every signature check.

`stripe events list --live --delivery-success=false` is the first thing to run
when PostHog shows `server_error` on `/api/stripe/webhook`: it names the exact
event Stripe is retrying, and Stripe retries a failed live delivery for three
days before disabling the endpoint. A host deleting an event mid-checkout used
to be one such cause (the cascade took the pending `purchases` row, and the
upsert then failed on the foreign key). Both halves of that are gone: the
foreign keys are `on delete set null` since the invoicing migration, so the row
survives and is updated in place, and the handler only falls back to the old
insert — and to the `OrphanedPaymentError` 500 — when no row exists at all.

**`vercel env pull` does not work on this project — don't reach for it.** The Vercel–Supabase integration created all 16 of its variables as _Sensitive_, which on Vercel means write-only: the value cannot be read back by the CLI, the API or the dashboard, and a pull returns the literal string `[SENSITIVE]` for every one. This is a property of the Sensitive flag, not of the environment scope, so re-scoping them to Development does not help either. Copy the three values from the Supabase dashboard instead.

The integration's other variables are irrelevant here: the `POSTGRES_*` ones are connection strings for direct SQL clients, and `supabase-js` talks over HTTP. It also provisions Supabase's newer `publishable`/`secret` keys alongside the legacy `anon`/`service_role` pair — the code expects the legacy names; migrating is a deliberate choice, not something to drift into.

Deployed builds are unaffected: Vercel injects all of these at build and runtime. This is purely a local-development concern.

## Current state

- **`docs/mvp-backlog.md` is the historical plan for the album build.** Most of
  it describes a product that no longer exists. Read it for the decisions that
  still hold (slug shape, region, ownership scoping, self-serve delete) and
  ignore the phase list.
- **Bilingual marketing site** — `apps/web/app/[locale]/page.tsx` composes the
  homepage for `/en` and `/hu` from `apps/web/components/landing/*`: a bottom
  navigation bar on desktop (top bar on phones), hero, proof and reviews,
  occasion tabs, three steps, FAQ, closing CTA, footer card and a desktop QR
  card. Its copy is `apps/web/lib/landing-copy.ts`; the phones are the
  `components/site/phone-mock.tsx` screens drawn at scale by
  `components/landing/scaled-phone.tsx`. It has its own fonts
  (`components/landing/fonts.ts`: Roboto Serif at `wdth` 125, Inter, Crimson
  Text) standing in for the design's Rosemartin and Pretendard, which are not
  licensed here and lack Hungarian accents.

  Pricing, the occasions index and its four pages, the blog and every
  article, about, contact, legal notice, privacy and terms use the same
  system from `components/pages/*`: `SiteShell` (the landing's fonts and
  navigation, and the flat `SiteFooter`), `SiteFaq` (native `<details>`),
  `SiteClosing`, `OccasionPage`, `BlogArticle` and `InfoPage`. Each route
  still owns its own `generateMetadata` and canonical. Article bodies are the
  existing MDX, rendered with `proseComponents` and styled by `.site-prose` in
  `globals.css`; covers come from `lib/content/covers.ts`, not frontmatter,
  because `image` is the Open Graph image. The contact page's withdrawal and
  photo-removal forms are the real `submitLegalRequest` forms inside rows that
  open on `#elallas` / `#kepeltavolitas`. Everything else (alternatives,
  comparisons, the Early Couple page) still uses `components/site/navbar.tsx`
  and `footer.tsx`. `/` is negotiated per visitor by
  `apps/web/proxy.ts` (`apps/web/lib/locale-preference.ts`): a saved switcher
  choice (`ourfilm_locale` cookie, written only by a switcher click), then
  `Accept-Language`, then English — a 307 that keeps the query and is
  `private, no-store` with `Vary: Cookie, Accept-Language`. `next.config.mjs`
  must not grow a `/` redirect again: config redirects run before the proxy.
  `defaultLocale` in `apps/web/lib/i18n.ts` is separate and defaults to English:
  `x-default`, `/llms.txt`, the shared 404 and error screens, and every
  `?lang`-less product page via `resolveLocale()` follow it. Neither decides
  anything about payment.

- **The homepage and `/hu/arak` describe the disposable-camera product.** The
  old upload demo, technical quality comparison, occasions carousel and
  instant-arrival pitch are no longer in the homepage flow. The unused
  components may still exist while secondary marketing content is revised; do
  not render them again without rewriting them around the camera experience.
- **All migrations are applied on the remote** and `pnpm types:check` matches.
  The disposable camera schema is live: `participants`, the reveal trigger, the
  capture RPCs and the private bucket.

  **Check, never assume, which migrations are live.** This section claimed for
  a while that roles and billing were unpushed after they had been pushed, and
  a stale note here is worse than no note: it made an ordinary one-migration
  deploy look like it would switch on billing as a side effect.
  `pnpm supabase migration list` compares local against remote and is the only
  answer worth trusting.

- **The guest write RPCs are `service_role` only, and that needs an explicit
  revoke.** `revoke all … from public` does **not** remove Supabase's grants:
  it grants execute to `anon` and `authenticated` _directly_, so the function
  stays wide open. `20260825080000_lock_down_capture_rpcs.sql` exists because a
  test caught exactly that — `join_event` and `reserve_shot` were callable with
  the anon key that ships in the browser bundle, which would have made the
  httpOnly session cookie pointless. `20260818172146` is the same lesson on
  `owned_events_with_previews`. Always revoke from `anon, authenticated` by name.

- **`pnpm seed` needs `SEED_HOST_EMAIL`** when the project has more than one
  account. It creates a camera that is open now, reveals instantly, and has five
  participants with photos — every screen reachable without editing a timestamp.

- **Roles are live; Stripe is live in production and in test mode locally.**
  `apps/web/.env.local` has the four `STRIPE_*` keys in test mode, so a host can run a
  full test checkout on a dev machine; Vercel Production has them in live
  mode, so a real host can pay. Preview has none and says payment is not
  switched on. See Local env and Billing.

- **Production auth email is localized by a signed Send Email Hook.** Both
  `signInWithOtp` callers put `lang=en|hu` in `emailRedirectTo` and user
  metadata. `/api/auth/send-email` verifies Supabase's Standard Webhooks
  signature, renders exactly that language and sends through Resend with the
  webhook ID as an idempotency key. The HTML files in `supabase/templates/`
  are English-only local-stack fallbacks; static templates cannot select a
  locale and must not replace the production hook. Deployment details are in
  `supabase/templates/README.md`.

- **Three host event emails are built.** A creation confirmation, a reminder
  at 10:00 two calendar days before the local `capture_end_at` date, and a
  thank-you at 09:00 the day after, all in the event's own locale. They share
  `apps/web/lib/email/layout.ts` with the auth and album-ready mail. Deployment
  requires both event-email migrations and `OURFILM_EVENT_EMAILS=true`;
  `docs/event-emails.md` holds the cutover steps. Verify deployed migrations
  and configuration rather than assuming this working copy reflects them.

- `apps/web/lib/slug.ts` mints the slug, and it is an **opaque 10-character code** with nothing of the event name in it. It stopped carrying a readable stem when renaming shipped: the stem is minted once and printed onto QR cards, so a renamed event's link said the old name for ever. There is no `slugify()` any more and `generateEventSlug()` takes no arguments — nothing a caller could pass should influence an address. The marketing previews show `EXAMPLE_SLUG` for the same reason: a mockup with a name in the URL teaches hosts to expect a link they will never be given. Events created before September 2026 keep their name-shaped slugs; nothing reads them.
- `apps/web/vercel.json` pins functions to **`fra1`**. Supabase is in `eu-central-2`
  (Zurich) and Vercel's default is `iad1` (Washington DC), so every query on
  the guest path was crossing the Atlantic twice. Frankfurt is the closest
  Vercel region. If the Supabase project ever moves, move this with it —
  nothing else in the code notices, and the symptom is a uniformly slow app.

## `redirect()` from a Server Action rejects on the client (settled)

`apps/web/app/(product)/auth/callback/callback-exchange.tsx` calls
`completeSignIn` — named `completeMagicLink` until Google sign-in gave it a
second credential to redeem — and used to treat any rejection as a transport
failure, sending the browser to `/host/login?error=link`. But `redirect()` reports itself **by throwing**, and a
Server Action re-throws that on the client — so the success path arrived in the
same `catch`. The proxy then bounced the by-then-signed-in visitor from the login
route to `/host`, which is where an ordinary login was going anyway. It looked
correct for every login this product has ever done, and only became visible when
a link carried a `next`: the destination was silently discarded.

`isRedirect()` in that file recognises the `NEXT_REDIRECT` digest. Any new
`.catch` around a Server Action that redirects needs the same guard.

## The guest gate is in the pages, not the layout (settled — learned the hard way)

`readParticipantTokenHash()` (`apps/web/lib/participants.ts`) reads the httpOnly cookie,
and **each guest page checks it and returns or redirects before fetching
anything**. Do not move this back up into `apps/web/app/e/[slug]/layout.tsx`, however
tidier that looks:

- Next renders the child segment and hands the layout the **result**. A layout
  that declines to render `children` still lets the page run — verified: a gated
  gallery served all seven `thumb_path`s and every uploader name in the flight
  payload to a visitor who had typed nothing. Only an early return inside the
  page skips the query.
- The old localStorage check could only run after hydration, so every guest who
  had already joined saw the gate flash on every navigation.

Joining navigates once, from **inside the server action** (`redirect()` after the
cookie is set) rather than from a client effect. An effect keyed on
`useActionState`'s state has no stable resting point — that state is a fresh
object on every render — so the success path would depend on render timing
rather than on the action having succeeded.

**`apps/web/app/e/[slug]` has no `loading.tsx`, deliberately.** With one present, the
Suspense boundary around the join screen never completed on the client: the
server-rendered form stayed in the DOM unhydrated, so the submit button was
permanently disabled while typing still showed text. Verified by A/B — remove the
file and the page hydrates, restore it and it does not (Next 16.3, both `next dev`
and a production build). The route is a QR landing page reached by full page
load, so there is no prefetch for a loading boundary to enable anyway. If you add
one back, re-test that the join form actually submits.

The cookie is still **not a privacy boundary** — someone who copies it
impersonates that participant, and album privacy rests on the unguessable slug.
What it is, is the thing that stops a guest spending someone else's film, or more
than their own.

## Analytics: PostHog, under conditions (settled)

PostHog exists here for one reason first: when a guest's photo does not make
it, somebody should find out. The queue in `apps/web/lib/upload-queue.ts` knows every
outcome, and until this it told a `console.error` in the guest's own browser.
`apps/web/lib/telemetry.ts` names every event; each carries the event id and, where
there is one, the capture id (both random uuids), plus whether the browser
thought it was online. Filter on `event_id` and the question "did anyone at
this wedding lose a photo" has an answer. The guest path, in order:

| Event                        | Answers                                                                        |
| ---------------------------- | ------------------------------------------------------------------------------ |
| `guest_page_viewed`          | How many scans reach the ticket, and what they find (camera, gallery)          |
| `guest_join_refused`         | Cap reached vs. a bug — a refusal on an open camera is the latter              |
| `camera_opened`              | The denominator for the OS camera hand-off                                     |
| `shutter_pressed`            | A file came back; `away_ms` is how long the OS had the screen                  |
| `upload_picker_opened`       | "Choose photos" tapped in the after-event window, with frames left             |
| `photos_chosen`              | A selection came back: how many, and `accepted: false` if it exceeded the roll |
| `photo_chosen`               | One picked photo queued — the gallery's `shutter_pressed`, with its capture id |
| `capture_preparation_slow`   | Successful preparation over five seconds, with safe size metadata              |
| `upload_issue`               | One deduplicated issue: stage, class, attempt and whether terminal             |
| `upload_renders_uploaded`    | Every render sent answered; `upload_ms`, `renders_sent`, keyed by `attempt_id` |
| `upload_resumed`             | A retry skipped work already done: `committed`, `commit`, or some renders      |
| `upload_commit_started`      | The commit was sent — which side of this a `pending` row stopped on            |
| `upload_commit_finished`     | Its answer: `committed`, `refused` with the server's code, or `failed`         |
| `upload_attempt_interrupted` | A teardown ended the attempt, and at which stage                               |
| `upload_backgrounded`        | The page was hidden or unloaded with an attempt still running                  |
| `upload_confirmed`           | Done, with `elapsed_ms` from the shutter                                       |
| `upload_restored`            | A shot replayed after a killed tab, with its age                               |
| `upload_discarded`           | A stored row thrown away unseen: expired, exhausted, empty                     |
| `upload_store_unavailable`   | IndexedDB gave up, and at which stage — photos will not survive                |
| `gallery_photo_opened`       | Somebody looked at the developed album — the format's whole payoff             |
| `gallery_image_failed`       | A render would not load; URLs never expire, so a missing object or net         |
| `invite_shared`              | The link left the page, or the clipboard refused and it did not                |
| `client_error`               | A rendered error boundary, with redacted stack locations                       |
| `server_error`               | An unhandled or critical handled server failure by operation                   |

Gallery picks never fire `shutter_pressed` — they are `photo_chosen` — so the
camera funnel below stays about the camera. Cancelled pickers are
`upload_picker_opened` minus `photos_chosen`.

Cancelled camera hand-offs are `camera_opened` minus `shutter_pressed`; there
is no reliable client-side signal for a cancel, so none is invented. How often
iOS actually reclaims the tab is `away_ms` together with `upload_restored`.

**The host path is the second half, and it is keyed differently.** Cookieless
persistence means there is no person to join a funnel on, so each event
carries the correlation key its own funnel needs: `creation_key` — the draft's
own random uuid, minted in the browser before any row exists — for the four
onboarding screens, and `event_id` from the moment there is a row.

| Event                           | Answers                                                                        |
| ------------------------------- | ------------------------------------------------------------------------------ |
| `onboarding_step_completed`     | Which of the four questions a host stops at. No row exists yet                 |
| `onboarding_plan_chosen`        | Free or unlimited, and whether the paid tile was even offered                  |
| `onboarding_create_attempted`   | The last CTA and what came back; `auth_required` is the email round trip       |
| `onboarding_save_viewed`        | The save screen opened after `auth_required`, and for which plan               |
| `draft_restored` / `_discarded` | Whether the restore prompt appears at all — it silently stopped once           |
| `draft_missing_on_complete`     | A magic link opened in a browser with no draft: the event is lost              |
| `quota_banner_viewed`           | Fires at limit−1 (`state: near`) and at the limit (`full`), seen by the host   |
| `quota_upgrade_clicked`         | …and went to the billing card                                                  |
| `photo_moderated`               | How much of an album a host takes out, after the round trip                    |
| `album_export_requested`        | The Album button, and which path the endpoint chose: `browser` or `prepared`   |
| `album_export_browser_finished` | A small album zipped in the host's browser reached the save dialog             |
| `album_export_browser_failed`   | …or did not, and at which stage. A blob that fails to save is otherwise silent |
| `create_own_album_clicked`      | The guest-to-host loop, from the bar under a revealed album's grid             |
| `sign_in_started`               | Which way in a host chose — Google or an email link — and from which screen    |
| `sign_in_blocked`               | …and the hand-off never began, so no settle is coming and they are still here  |

The two `sign_in_*` events carry the draft's `creation_key` when they come
from the save screen, so an onboarding sign-in joins to
`onboarding_save_viewed` and the server's `event_created`. A sign-in from
`/host/login` has no draft and reports the method alone.

**And the server reports what the browser cannot see honestly** — a payment
Stripe confirmed rather than a browser that reached a success URL, a stream
that finished, a row that exists. `reportServerEvent` in `apps/web/lib/telemetry-server.ts`
is the whole of it, and it is a separate list from the browser's because these
are separate promises: every property is reduced to a bounded scalar, and
`event_id` and `creation_key` are refused unless they are uuids.

| Event                          | Answers                                                                       |
| ------------------------------ | ----------------------------------------------------------------------------- |
| `checkout_started`             | A host reached Stripe, and from which of the two entry points                 |
| `checkout_blocked`             | …or was refused first, and why. Every reason is a sentence the host read      |
| `checkout_settled`             | What Stripe reported server to server: paid, failed, expired, refunded        |
| `checkout_confirmation_viewed` | What the host was _told_ after paying, and how long the confirmation took     |
| `event_created`                | The row exists, with the shape the host chose and whether it was a repeat     |
| `event_deleted`                | The one destructive path, with the album's size and age                       |
| `shot_reserved_in_grace`       | A frame reserved after the close through the 24 h upload grace, and how late  |
| `after_event_reserve`          | A gallery upload admitted or refused by name; how late, and if a late joiner  |
| `photo_deleted`                | A frame destroyed, and whether it was already hidden when they did it         |
| `event_setting_changed`        | What hosts adjust on a running camera, and how far they move the end          |
| `album_export_queued`          | A large album was asked for; a job row exists and nothing is built yet        |
| `album_export_started`         | An archive began: the stream started, or a worker claimed the job             |
| `album_export_finished`        | …and finished. `missing_count` is silent data loss and wants an alert         |
| `album_export_failed`          | A worker gave up on an attempt; `final` is the one the host sees              |
| `album_export_email_sent`      | Resend accepted the album-ready mail. Its absence after a finish is the alert |
| `album_export_email_failed`    | …or refused it; the sweep retries up to five times                            |
| `album_export_sweep`           | One run of the cron-driven sweep. No run for an hour is the alert             |
| `auth_email_sent`              | The mail was accepted, in the language the hook actually rendered             |
| `sign_in_settled`              | What the callback redeemed, by method. A start with no settle turned back     |
| `invoice_issued`               | A Hungarian invoice exists in Billingo and was emailed to the buyer           |
| `invoice_failed`               | …or was not. `blocked` is the Billingo document quota, which needs a human    |
| `invoice_cancelled`            | A refunded purchase's invoice was cancelled with a storno document            |
| `invoice_sweep`                | One run of the invoice retry sweep. No run for an hour is the alert           |
| `event_email_sweep`            | One run of the host event-email sweep; `skipped` separates paused from dead   |
| `commit_shot_received`         | A commit reached the function; its ids are the browser's claims               |
| `commit_shot_finished`         | …and how it ended, by name, with the row read back after the commit           |

`checkout_confirmation_viewed` is the one event about the host rather than
the money, and it exists because `checkout_settled` cannot answer the
question that generates the support email. A webhook landing two seconds
after the host gave up is indistinguishable, to Stripe, from one that landed
while they were still reading. `settling` counted against a later `paid` on
the same `event_id` is how long confirmation takes from where the host is
standing; `unconfirmed` is somebody who reached that screen with no payment
we could find, which is either a typed URL or something wrong.

The five upload steps and the two `commit_shot_*` events are the stretch a
`pending` row with its files in Storage sits in, and
`docs/upload-commit-observability.md` maps every path there and holds the
queries. Each attempt carries an `attempt_id` from the queue to the server.
They break two habits on purpose: the browser ones are urgent, because the
ending they exist for is a tab that dies a second later; and the server ones
go through `after()` rather than being awaited, because `posthog-node`'s
retries can hold a response past the browser's commit timeout. Server events
carry `photo_ref`, the SHA-256 of the photo id, never the id — with the bucket
public, `event_id` plus `photo_id` is a link to the picture.

Four of those pairs are read as gaps rather than as counts. A
`checkout_started` with no `checkout_settled` is an abandoned Stripe page; an
`album_export_started` with no `album_export_finished` is an export that timed
out or was cancelled; a `sign_in_started` with neither a `sign_in_blocked` nor
a `sign_in_settled` is somebody who reached Google's consent screen and turned
back — the one part of that path neither end can see alone; and
`quota_banner_viewed` with `state: full` and no later `checkout_started` on
the same `event_id` is a host watching guests be turned away. The last of those is the
number this product most needs.

Everything reported from the browser about the host is **best effort by
design**: PostHog loads on idle, and a screen that navigates immediately — to
Stripe, to a fresh event — can leave before the buffer flushes. Every outcome
that has to be counted exactly is on the server's list instead. That is why
`event_created` is reported from the action and not from the form.

It was adopted under conditions, and `apps/web/tests/unit/telemetry.test.ts` pins each
one so loosening it is a visible decision rather than a config drift:

- **EU cloud only.** Ingest is `eu.i.posthog.com`, the UI host
  `eu.posthog.com`. Supabase is in Zurich and the customers are Hungarian.
- **Nothing written to the device.** `cookieless_mode: 'always'` and memory
  persistence: no cookie, no localStorage, no `identify`. There is no consent
  banner in the QR flow, and the privacy page's "no non-essential cookie or
  similar tracking technology" sentence must stay true. Identifying hosts is
  a separate decision that would need consent copy first.

  **The PostHog project must have "Cookieless server hash mode" enabled**
  (Project Settings → Web analytics). Without it every event the browser
  sends is dropped at ingestion while the endpoint still answers `200 Ok`,
  so the Network tab looks healthy and Live events stays on "Waiting for
  events…" for ever. That is how the first project was set up, and it cost
  an hour: the token validated, a plain `curl` event arrived, and nothing
  from the page did. A new project needs that switch before anything else.

- **No session replay, autocapture, SDK pageviews, exception capture,
  console capture, performance capture, surveys, heatmaps or person
  profiles.** Replay would record photos and guest names into a third-party
  tool. Only the events in the tables above are sent, plus `$pageview`.
- **Pageviews are sent by hand, on every page, product and marketing.**
  `PostHogLoader` calls `trackPageview` on each route change; the SDK's
  `capture_pageview` stays off. The event carries origin plus path — the
  sanitizer masks `/e/<slug>` and `/host/events/<slug>` — and **never a
  title**: posthog-js stamps `document.title` at send time, so a pageview
  buffered before attach would carry another page's title, which on a host
  page is the event's name. `sanitizeEvent` deletes it. `/auth/callback`
  records none. Routine events use the
  SDK batch; rare failures request an immediate send.
- **Behind our own origin.** The client talks to `/ingest`, which
  `apps/web/next.config.mjs` rewrites to PostHog. That keeps `connect-src 'self'` in
  the CSP, and an ad blocker cannot silently drop the upload reports.
  `skipTrailingSlashRedirect` is on for the same reason — the client POSTs to
  `/ingest/e/` and Next's redirect ran before rewrites — and `apps/web/proxy.ts` issues
  the 308 for every other trailing-slash URL, so the marketing site's URLs
  behave exactly as before. `curl -I /hu/arak/` must still say 308.
- **No slug, query string, event name, guest name, email, error message,
  Stripe identifier or photo ever leaves for PostHog.** `sanitizeEvent` masks `/e/<slug>` and
  `/host/events/<slug>` in every string property, removes complete queries and
  fragments from URL properties, and replaces titles on event routes. The
  loader does not initialize at all on `/auth/callback`, where a magic-link
  credential lives in the query until exchange. Client error stacks retain
  code locations but replace the message; server reporting accepts only an
  error class, safe operation, route template and optional digest. Server
  _events_ go through `safeServerValue`, which reduces a string to a token,
  drops a non-finite number and refuses anything in `event_id` or a `_key`
  field that is not a uuid — so a slug or a name that reached one of those
  fields by mistake arrives as `null` rather than as itself. A renamed event
  reports that it was renamed and never the new name; a checkout reports the
  event id and never the Session. `apps/web/tests/unit/telemetry-server.test.ts` pins
  both halves.
- **Loaded late, and only where a key exists.** `apps/web/components/analytics/
posthog-loader.tsx` imports `posthog-js` on idle from both root layouts.
  Not `apps/web/instrumentation-client.ts`, which runs before hydration on every
  page; a QR landing on venue wifi does not wait behind analytics. Outcomes
  reported before the client attaches are buffered in `apps/web/lib/telemetry.ts`.
  The marketing site loads it the same way, from `apps/web/app/[locale]/layout.tsx`,
  and sends pageviews and nothing else.

Feature flags are off (`advanced_disable_flags`) so no `/flags` request is
made on every page load; flip it when the first flag exists.

Browser events use `NEXT_PUBLIC_OURFILM_ENV` to separate local development,
previews and production. Vercel must set it explicitly per environment; without
it the browser falls back to `NODE_ENV`, which cannot distinguish preview from
production. Server errors use `VERCEL_ENV` automatically and go directly to
the EU ingest host through `posthog-node`; no request headers, bodies, concrete
URLs, messages or stacks are passed to that client.

The dashboard is part of the implementation. Before production:

- keep the project in PostHog Cloud EU and execute the account DPA;
- verify organization and project IP capture are disabled;
- keep Cookieless server hash mode enabled, or browser events are discarded;
- enforce the privacy notice's maximum 12-month event retention;
- restrict project access and create alerts for `server_error`, terminal
  `upload_issue`, `upload_store_unavailable`, a non-zero `missing_count` on
  `album_export_finished`, `checkout_blocked` with reason
  `stripe_not_configured` (which in production means a host was offered a
  payment the deployment cannot take), and `sign_in_settled` with
  `outcome: failed` on `method: google` (which means the same about a way in —
  see `docs/google-sign-in.md`);
- set the project token and the correct `NEXT_PUBLIC_OURFILM_ENV` separately
  for Vercel Development, Preview and Production.

`posthog-node` follows Node's security-patched runtime floor: the installed
version requires Node `^20.20.0` or `>=22.22.0`, and the root `package.json`
declares `engines` to match. CI and the export worker's image run Node 24,
where TypeScript type stripping is no longer experimental — which is also why
the worker's tests stopped having to filter Node's warnings. Upgrade a local
Node 22.18 installation before the next dependency install even though the
current build still runs on it; deployed functions must use a supported
patched runtime too, so check the Vercel project's Node setting when this
changes.

## The upload queue survives the tab (settled)

Tapping the shutter hands the tab to the OS camera, and iOS reclaims a
backgrounded Safari whenever it likes. There is no retake, so a photo that
lived only in memory was a lost moment.

The camera file is written to IndexedDB (`apps/web/lib/upload-store.ts`) the moment the
shutter fires, and deleted once `commit_shot` confirms. **What is written is a
copy of the bytes, never the input `File` itself.** On iOS that object is a
handle to a temporary camera file that does not outlive the page; a raw row
holding it came back on reload with its size intact and nothing behind it, and
`createImageBitmap` threw `InvalidStateError`. Two guest photos were lost that
way in September 2026 before `apps/web/lib/blob-bytes.ts` existed. **The copy alone
was not enough:** on the preview, with the handle replaced, our own 2.2MB
canvas-produced master came back unreadable the same way after a reload.
WebKit keeps a Blob property as a separate file beside the database, written
outside the transaction, and that file does not reliably survive the page
going away right after the write. So the store serialises the bytes **inline as
an ArrayBuffer** and rebuilds a Blob on read; when `put` resolves the bytes are
in the database. A restored row is
also probed with a four-byte read and discarded as `unreadable` if that fails,
because retrying a read that cannot succeed only spends the budget in front of
the guest. Prepare failures carry a `step` (`decode` | `encode`) and `raw`, so
the next unknown one is not a mystery. `apps/web/lib/upload-queue.ts`
uploads one shot at a time and replays whatever a killed tab left behind. First
attempts keep capture order; a failed shot is deferred until the next retry
signal while later shots continue. A failure that is not about the photo — no connection, or a refusal about the server such as the uploads kill switch — ends the pass instead, so an outage costs one request per retry rather than one per queued photo. Persistence swallows: private mode is the
old in-memory behaviour.

**Compress once, then store the master — and write the raw file first.** The
row's `blob` is the camera original for a second or two, then
`compressForStorage` replaces it with the 3200px master and sets `compressed`.
Order matters both ways round. Persisting before the decode is the point of the
store: a 48MP HEIC is a ~50MB bitmap, and a guest who taps the shutter again
mid-compression backgrounds the tab holding it, which is exactly what iOS
reclaims. And storing the master rather than the original is what keeps libheif
off the resume path — every retry used to decode the HEIC again. `view` and
`thumb` are derived from the master at upload time; the master itself goes up as
it stands, so it gains no second generation and the print-ready promise holds.

`takenAt`, `width` and `height` are stored as scalars beside the blob because
the canvas round trip strips EXIF — that is how GPS is removed — so once the
master exists there is nothing left to read them from. `taken_at` is what the
host's ZIP export sorts the whole album by, and a resumed shot without it lands
at the bottom of the wedding.

Resume replays with the same capture id — that id is `reserve_shot`'s
idempotency key. Do not persist photo ids or signed URLs; a replay gets fresh
ones. Do not release a reservation between retries.

**A replay resumes where the last attempt stopped, and the server says where
that was.** `reserve_shot` replaying an existing reservation also returns the
row's `photo_status` and the byte size of each render already in Storage
(`20260912160000`), and `planResume` in `apps/web/lib/upload-resume.ts` is the
whole decision: a `ready` row is confirmed without sending anything — its
commit went through and the answer was lost; a pending row with all three
renders goes straight to the commit; otherwise only the missing renders go up,
and the master is decoded only when the view or thumb is among them. The
device keeps no checkpoint of its own on purpose: the endings this exists for
are answers it never received. A raw row vouches for nothing in Storage — its
next decode is a different master — so a master prepared from one is written
back to the store before it is uploaded.

A failed shot stays on the strip and is retried after `RETRY_MS`, and also on
`visibilitychange` / `pageshow` / `online`. Every network step has a timeout:
a hung `fetch` otherwise wedges the whole uploader. Four attempts or 24 hours
and the bytes are dropped. `ended` and `no_shots` drop only the refused shot —
a later item may already hold a valid reservation. Other refusals wait and
retry.

There is a **24-hour upload grace after `capture_end_at`** for a shot that has
not reached `reserve_shot` yet. The queue reports when the native-camera handoff
started; after the event, the RPC accepts a new guest reservation only if the
participant's server-stamped `joined_at` predates the close, that device time
falls inside the capture window, and the request arrives inside the grace. A
web server cannot cryptographically prove an offline device timestamp, so the
existing participant's fixed roll is still the abuse ceiling. An existing
reservation remains the stronger proof and replays without this timestamp gate.

**Hosts are not told about the grace _in the app_ (settled).** A revealed album
can gain photos for up to a day after the close, and a host who downloads the
ZIP at the end of the party can miss them. That is accepted silently on every
screen: no line on the album, the export or the settings screen. It was weighed
and declined, so do not add one without asking. `shot_reserved_in_grace` is how
often it actually happens.

**The after-event email is the one exception**, and it is narrow on purpose.
That mail arrives at 09:00 the morning after — inside the grace, and at the
moment a host is most likely to download the album and stop looking — so it
carries one sentence saying photos may still arrive from phones that were
offline. It names no window and no duration, because a number is a promise
about a device nobody controls; it only stops a host concluding that what they
see is final. The rule it narrows is still the rule everywhere else: a screen
tells nobody. Deleting the `note` on the `ended` branch of
`apps/web/lib/email/event-email.ts` reverses this and nothing else depends on
it.

**The attempt budget is only ever spent on an answer from the server**, and
`apps/web/lib/upload-failure.ts` is the whole of that judgement. Four attempts at ten
seconds is forty seconds — a marquee, a lift, a walk to the car park — so
charging for requests that never left the phone deleted the photo outright.
A connection failure, a teardown (`stop()` runs on unmount) and a refusal about
the server rather than the photo (`uploads_disabled`, `storage_limit`, …) all
hand the attempt back; a 5xx does not, or a photo Storage will never accept
would retry for a day. Mind the trap: `uploadToSignedUrl` returns a
`StorageUnknownError` with the real `TypeError` one level down in
`originalError`, so the obvious `name === 'TypeError'` check is false for every
genuine failure — and getting it wrong throws nothing and logs nothing, which
is how it shipped. Both halves are pinned in `apps/web/tests/unit/upload-failure.test.ts`
and in the queue suite; sabotaging either direction turns them red.

## Optional after-event uploads

A host can let guests add photos **from their phone's gallery** for 24 hours
after `capture_end_at`: `events.post_event_uploads_enabled`, off by default,
turned on in settings only (`post-event-uploads-card.tsx`) — onboarding does
not offer it. It is not a second roll and not an extension
of the event — those photos spend the same fixed roll, land in the same album,
and neither `capture_end_at` nor `reveal_at` moves.

- **`reserve_shot` has a fifth argument, `p_source`** (`camera` |
  `post_event`), and it is the whole gate. A `post_event` reservation needs the
  option on and server time after `capture_end_at` and strictly before 24 hours
  later — checked under the participant lock, beside the roll count. The
  device's own timestamps play no part.
- **A guest who first joins after the close qualifies.** The guest who never
  scanned the QR code at the party and still has photos on their phone is
  exactly who the window is for, so `joined_at` is deliberately not checked
  (unlike the camera grace, which still requires joining before the close).
  What bounds a late joiner is what bounds everyone: `join_event`'s
  participant cap on a free event, the host's roll, and moderation. The four-argument overload is a
  wrapper that passes `camera`, so the existing camera grace above is
  unchanged and independent of the option.
- **An existing reservation replays before either gate**, exactly as for the
  camera: turning the option off, or crossing the deadline, never strands a
  photo the server already accepted.
- **Gallery picks are admitted early.** The queue persists
  `source: 'post_event'` on the stored row (absent means a legacy camera row —
  never infer it from EXIF), and requests the reservation as soon as the raw file is
  in IndexedDB, before compression. A guest who picks ten photos at 23:58
  should not lose them to a sequential decode queue. Compression of a
  multi-select is serialised (`compressionTail`) so a phone never holds
  several 48MP bitmaps at once.
- **`postEventUploadsAreOpen` in `apps/web/lib/camera.ts` is a display
  predicate only** — it decides whether the guest page shows the gallery
  button; the RPC decides what is accepted.

This is a deliberate, host-chosen exception to "no preview, no retakes": a
guest choosing from their own gallery is choosing which shots to keep. It is
off unless the host turns it on, and the landing page does not advertise it.

## The create flow is four full-screen questions (settled)

`/host/events/new` asks four things, one per screen, in a shared shell
(`apps/web/components/host/onboarding/*`): the name, when the event ends, when the
photos appear, and how many guests. Modelled closely on Once's onboarding:
full-bleed dark screens, one question each, a back arrow top-left, a step
counter and the CTA pinned to the bottom.

**Roll length and gallery visibility are not asked.** They used to share the
last screen; now they take their defaults — `DEFAULT_SHOTS` (24) and visible —
and settings is the only place to change them, as it is for after-event
uploads. The draft schema still carries all three, defaulted, because the
server action reads them and an older draft that holds an answer keeps it.

**The free path accepts the Terms by pressing.** There is no checkbox: the
CTA that commits the draft (signed-in "Létrehozás", signed-out "Tovább a
mentéshez") sits over a line saying that creating the event accepts the ÁSZF
and the privacy notice, and pressing it sets `legalAccepted` on the draft.
The server still refuses a create without it. The paid path accepts the same way;
its early-performance declaration is asked once, on the checkout screen beside
the price, where `startEventCheckout` requires it — not a second time here.

- **The camera opens the moment the event is created.** `capture_start_at` is
  stamped by the server action, not sent from the browser, so there is no clock
  skew between the phone that filled the form and the row that gets inserted.
  The host is only ever asked when it _ends_ — and `capture_start_at` is
  therefore never shown or edited anywhere in the admin either. Settings offers
  `capture-end-card.tsx` alone, `setCaptureEnd` reads the start off the row to
  validate against, and the event page's summary has no "kezdete" line. A start
  field would be a second date to keep straight for a value that is always "when
  I pressed the button", and reopening a closed camera is what moving the _end_
  forwards already does.
- **The timezone is never asked.** It is read off the browser
  (`browserTimeZone()`) and stored with the event, so every later screen still
  formats in the event's own zone. The zone reaches the client one render late,
  through `useSyncExternalStore` rather than an effect — see
  `apps/web/components/host/onboarding/use-browser-time-zone.ts`.
- **There are two reveal choices:** immediately, or when the event ends. The
  database still understands its legacy `custom` mode, but neither onboarding
  nor settings exposes or accepts it.
- **The guest count is a plan, not a setting.** There is no `max_participants`
  column and nothing about the inserted row differs between the two choices:
  the free tier is `free_participant_limit()` distinct participants enforced
  inside `join_event`'s row lock, and only a paid `purchases` row lifts it. So
  picking **Korlátlan** on the last screen only changes where the host lands —
  the saved event's checkout screen instead of the event itself — and an
  abandoned checkout leaves an ordinary free event, which is what the
  ledger's `pending` row already describes. `FREE_PARTICIPANT_LIMIT` in `apps/web/lib/onboarding.ts` mirrors the
  database function so the screen can name the limit before the row exists.
- **Onboarding offers the paid tier; creating the event never starts a
  payment.** The paid tier is offered to the _host_, at the one moment they
  are thinking about how many people are coming, and a guest turned away
  mid-party is still shown no checkout — that rule is about who is holding the
  phone, not about where the button lives. `createEventFromDraft` only saves:
  a `full` draft lands on `/host/events/<slug>/checkout`, where the billing
  country is confirmed and Stripe is started by the same `startEventCheckout`
  action as the settings card (`source: 'onboarding'`). A repeat of the create
  request lands there too. When no market is ready the paid tile is disabled
  and reads "Hamarosan" rather than a price, the same honesty
  `apps/web/components/host/billing-card.tsx` keeps.
- **`createEventCheckoutUrl` (`apps/web/lib/stripe/checkout.ts`) is reached
  only through `startEventCheckout`**, from the checkout screen and from the
  billing card in settings. Session metadata, the success and cancel URLs and
  the `pending` ledger row all live in one place, because every one of them is
  silently wrong when two copies drift.
- **There is no cover picker in the flow any more**, and nothing else offers
  one. `cover_path` stays nullable and every surface already renders an event
  without a cover; the upload branch in `createEvent` still works and is waiting
  for whatever surfaces the picker next.
- **`apps/web/app/host/events/new/page.tsx` must stay synchronous.** `apps/web/app/host/loading.tsx`
  wraps every host segment in a Suspense boundary, and an `async` page here
  suspends into it — after which the boundary never completes on the client and
  the whole flow is served as unhydrated markup. Same Next 16.3 failure as the
  `loading.tsx` note on `apps/web/app/e/[slug]`, reproduced here by A/B.

### It is filled in signed out (settled)

Nobody is asked for an account before they have seen what they are signing up
for. The whole flow is a form; the account is asked for after the last
question, on a save screen of its own (`save-event-screen.tsx`), when there is
finally something to save. A host who is already signed in never sees it.

- **`/host/events/new` is in `PUBLIC_ADMIN_PATHS`** (`apps/web/proxy.ts`), matched
  exactly — never by prefix, because it is one segment away from routes that
  list and mutate real events.
- **The answers live in `localStorage`** under `ourfilm:event-draft:v1`
  (`apps/web/lib/event-draft.ts`), zod-validated on read, expiring after seven days. That
  is the trade the feature is built on: **no anonymous rows in the database, no
  lost answers in the browser.** Nothing in the store is an entitlement — a
  `plan` of `full` there is a wish, and only a paid `purchases` row lifts a cap.
  The server re-validates every field.
- **The flow must not write the draft on mount.** It skips the first save
  deliberately: writing the untouched defaults over the stored draft is what
  made the restore prompt stop appearing, and `use-stored-draft.ts` primes its
  snapshot at module load to win the same race from the other side.
- **`/auth/event-complete` is where the magic link comes back to**, and it is
  under `/auth` for two independent reasons. Under `/host` it never hydrated
  (the `loading.tsx` trap again) so it silently did nothing; and a Server Action
  posts to the path of the page that owns it, so the proxy answered
  `createEventFromDraft`'s own POST with a redirect and discarded the call.
- **Idempotency is a database constraint, not a disabled button.** The draft
  carries a `creationKey`, and `events` has a unique index on
  `(owner_id, creation_key)`. A double tap, a reloaded callback, a second tab
  and a re-opened magic link all land on the event the first attempt made.
- **The draft is cleared only after the row exists**, and only by the code that
  saw it exist. That is why `createEventFromDraft` returns a destination instead
  of redirecting — a `redirect()` would navigate away before the browser could
  clear the one copy of those answers.
- **`pendingCreate` outlives the save screen.** It turns on when the server
  answers `auth_required` and only `/auth/event-complete` turns it off. Back
  from the save screen must not clear it: a link already in the host's inbox
  would otherwise open onto `not_pending` and create nothing.

## Optimistic updates (settled)

Five host-area controls show the result before the server has confirmed it. All
revert on their own — none carries hand-written rollback code.

- **`apps/web/components/host/moderation-grid.tsx`** — `useOptimistic` is held on the
  **grid**, not the tile, and takes an action union: a hide flips a row, a
  delete drops it. One piece of state because it is one — the list — and
  anything derived from it has to move on the same frame as the tile it
  describes. Per-tile state would flip the photo instantly and leave everything
  else a round trip behind, which reads as a bug.
- **`apps/web/components/host/guests-toggle.tsx`** — same reasoning, one boolean. A
  switch that sits still for a round trip is one a host taps twice.
  `post-event-uploads-card.tsx` is the same switch for the same reason.
- **`apps/web/components/host/shots-card.tsx`** — a five-way choice whose selected value
  is visible at a glance, so showing it immediately cannot mislead.
- **`apps/web/components/host/reveal-card.tsx`** — two named choices with no date in
  them any more, so it is the shots card's case, not the date card's —
  except "instant" while the album is still closed, which asks inline first
  and sends nothing until confirmed (`revealChoiceCommit`).

**Settings autosave, and has no Save button.** Every control reports to
`SettingsSaveProvider` (`apps/web/components/host/settings-save.tsx`): a landed
save flashes "✓ Mentve" in the header, a failed one shows the "Újra" toast,
whose retry sends the same value again. That toast is the host's one toast
(`HostToastProvider`, `apps/web/components/host/ui/toast.tsx`): one at a time,
held open while a pointer or focus is on it, and rendered inside a modal
dialog that registers with `useToastLayer` (the photo viewer, a sheet) so it
stays visible and tappable. The event name saves on blur and Enter
and is not optimistic — the field already shows the new name — so a failure
restores the stored one.

**The capture-end card is deliberately _not_ optimistic.** It saves on a picked
day or a committed time, and a failure puts the stored value back; a refusal
for an end before the event began outlines the field and names the value that
stayed. A field that displays a value the server refused would be lying about
the one value guests are held to — and unlike a boolean, there is no way to
glance at it and notice.

**Nothing on the guest side is optimistic any more.** The old `recent-uploads`
store showed a guest their own photo the instant it uploaded, drawn from the
`blob:` URL still in memory. That is exactly what a reveal model must not do, so
the store and its tiles are gone.

**The camera's shot counter is the one qualified exception, and it is not a
local decrement.** It shows `remaining - outstanding`: the last number
`commit_shot` returned, less the shots reserved on screen that have not come
back yet. Nothing is ever added to the server's answer, so the two settle onto
it as each shot lands and can never cross it. It reads a frame ahead because
the frame really is gone a frame ahead — `reserve_shot` takes it inside the row
lock before a byte moves — and the offline marker is what made the old
behaviour untenable: a guest with no signal sat on "9 left" with three photos
already spent. The shutter's own label still reads `remaining`, because
"Mentés…" is exactly the state where the roll is spent and the server has not
caught up.

## Routing (settled — QR codes get printed, so this is expensive to change)

| Route                                                                                      | Purpose                                                                                                                                                                                                       |
| ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/`                                                                                        | 307 to `/hu` or `/en` per visitor (saved choice, then `Accept-Language`, then English), from `proxy.ts`. Nothing renders here. Never a 308: the answer differs per visitor, and a cached 308 would outlive it |
| `/hu`                                                                                      | Marketing homepage. Permanent. Don't repurpose it.                                                                                                                                                            |
| `/hu/blog`, `/hu/blog/*`                                                                   | Articles, from `apps/web/content/blog/hu/*.mdx`                                                                                                                                                               |
| `/hu/arak`, `/hu/alkalmak/*`, `/hu/rolunk`, `/hu/kapcsolat`, `/hu/aszf`, `/hu/adatvedelem` | The rest of the marketing site                                                                                                                                                                                |
| `/auth/event-complete`                                                                     | Where a magic link sent from the create flow lands. Finishes the creation from the draft                                                                                                                      |
| `/e/[slug]`                                                                                | The complete guest flow: join, event status, native camera trigger and reveal-gated photos                                                                                                                    |
| `/e/[slug]/camera`                                                                         | Legacy URL. Redirects to the unified event page                                                                                                                                                               |
| `/e/[slug]/gallery`                                                                        | Legacy URL. Redirects to the unified event page                                                                                                                                                               |
| `/host`                                                                                    | The host's own area, Supabase Auth — magic link or Google. `/admin/*` 308s here                                                                                                                               |
| `/host/events/[slug]/checkout`                                                             | Where a paid draft lands once saved: confirm the billing country, then Stripe. Redirects to the event when already unlimited                                                                                  |
| `/host/events/[slug]/export`                                                               | JSON: what happens to this album. Up to 20 photos, a manifest the browser zips itself; above, where the prepared archive is                                                                                   |
| `/host/events/[slug]/export/stream`                                                        | The large-album path for now: the whole ZIP streamed through a function. Retired by the export worker                                                                                                         |

**Public pages are locale-prefixed; the product is not.** `/e/`, `/host`,
`/auth` and `/api` sit outside the locale tree on purpose: QR codes are printed
with the first, and `apps/web/proxy.ts` guards the second by the exact path
`/host/:path*`. Putting a locale in front of either would silently break a
printed code or an auth gate.

**The host area was `/admin` until it was renamed**, and the reason is worth
keeping: `profiles.role = 'admin'` is a real role — the operator who sees every
event — so the route was spending that word on the couple whose wedding it is.
`/host` is the product's own vocabulary and the exact counterpart of the guest
side's `/e/`. `apps/web/next.config.mjs` 308s `/admin` and `/admin/:path*` across; safe as
a catch-all in a way a bare one is not, because `/admin` has no siblings to
swallow. The **role** stays `admin` — only the route moved.

Every pre-prefix URL (`/arak`, `/blog/:slug`, …) 308s to its `/hu` twin from
`apps/web/next.config.mjs`. Those redirects are spelled out one by one — a catch-all
would swallow `/e/` and `/host`.

Plus one machine endpoint: `POST /api/stripe/webhook`, which is the only thing
that marks a purchase paid. Under `/api/` rather than the Hungarian namespace
because no human navigates to it and the URL is pasted into Stripe's dashboard.

The `/e/` prefix is what the landing page's phone mocks and demo QR card already show, and it keeps the root namespace free for marketing pages.

## Locales and the blog (settled)

`apps/web/lib/i18n.ts` holds `locales = ['hu'] as const`, and everything else is derived
from it: URLs, `generateStaticParams`, hreflang, the sitemap, RSS. Nothing else
enumerates languages.

**Articles are MDX files in `apps/web/content/blog/<locale>/`.** There is no registry to
keep in step any more — `apps/web/lib/blog/posts.ts` reads the directory, validates the
frontmatter with zod, and everything downstream follows from that. Frontmatter
is parsed off disk with `gray-matter` rather than imported out of the MDX,
because `@types/mdx` cannot type named exports.

**`id` is the article; `slug` is its address in one language.** They are
separate so a Hungarian URL reads Hungarian:
`/hu/blog/eskuvoi-foto-megosztas` and `/en/blog/wedding-photo-sharing` share
`id: wedding-photo-sharing`. Never find a translation by swapping the locale
segment in a URL — use `getTranslations(id)`. `related` in frontmatter lists
**ids** for the same reason.

**`apps/web/content/blog/CLAUDE.md` is the authoring guide** — frontmatter contract,
heading and link rules, the components available inside an article, Hungarian
copy conventions, and what the build refuses. It sits next to the articles so
it loads automatically when one is being written; read it before writing or
editing a post rather than reconstructing the rules from here.

### Adding an article

1. Write `apps/web/content/blog/hu/<slug>.mdx`. The filename **must** equal the `slug`
   in its frontmatter; the build refuses otherwise.
2. Frontmatter needs `id`, `locale`, `slug`, `title`, `description`,
   `publishedAt` (`YYYY-MM-DD`). Optional: `updatedAt`, `author`, `image`,
   `related`, `draft`.
3. Start the body at `##` — the `<h1>` is rendered from `title`, and a second
   one would be an SEO defect.
4. That is all. The route, the index entry, the sitemap URL, the RSS item and
   `/llms.txt` all follow from the file.

`draft: true` renders in `next dev` and disappears from a production build —
index, sitemap, RSS, related lists, and the URL itself 404s.

Posts can use `<Cta>`, `<Faq>` and `<Comparison>` (`apps/web/components/pages/prose-components.tsx`)
with no import line; they are injected through `apps/web/mdx-components.tsx`. Markdown
tables work via `remark-gfm`. **Remark plugins must be named as strings** in
`apps/web/next.config.mjs` — Turbopack runs the MDX pipeline in Rust and cannot accept a
JS function.

### Enabling English

1. Add `'en'` to `locales` in `apps/web/lib/i18n.ts`.
2. Uncomment the `en` line in `apps/web/lib/blog/mdx.ts`.
3. Run `pnpm typecheck`. Every `Record<Locale, …>` of UI strings becomes a type
   error listing exactly what needs translating — that is the checklist, and it
   is the reason those maps are typed that way.
4. Translate the marketing pages under `apps/web/app/[locale]/`.
5. **`<html lang>` — done, and this is the shape it left behind.** There is no
   `apps/web/app/layout.tsx` any more. Two root layouts render their own
   `<html>`/`<body>`: `apps/web/app/[locale]/layout.tsx` for the public site, which sets
   `lang` from its own segment, and `apps/web/app/(product)/layout.tsx` for `/e/`,
   `/host` and `/auth`, which has no locale segment and never gets
   `searchParams`. `proxy.ts` passes it the route kind and `?lang` in request
   headers (`apps/web/lib/document-locale.ts`), and it repeats the page's own
   decision: a guest's saved choice or `Accept-Language`, a host's profile
   language through `getHostLocale`, whose profile read the page shares. The
   product pages still mark their own subtree with `lang` as well, for the
   few that decide differently (the create flow and login go by `?lang`).

   What it cost, and what not to undo:

   - The route group is transparent, so `/e/<slug>` is still `/e/<slug>` —
     moving those folders did **not** change a printed QR URL. Verify that in
     the build's route table if you move them again.
   - Two root layouts leave no single layout to compose an unmatched-URL 404
     from, so the global 404 is `apps/web/app/global-not-found.tsx` behind
     `experimental.globalNotFound`. It bypasses layout rendering, so it imports
     `globals.css` and the font class itself and returns a whole document.
     `apps/web/app/[locale]/not-found.tsx` and `apps/web/app/(product)/not-found.tsx` still handle
     `notFound()` inside their own trees.
   - Shared shell lives in `apps/web/lib/document.ts` (one font instance, one metadata
     base, one viewport). `<html>`/`<body>` stay literal in each root layout.

   The interim fix this replaced was an inline script patching
   `document.documentElement.lang` after hydration. It left every
   server-rendered Hungarian page — all the indexed ones — shipping `lang="en"`.
   Do not reach for it again.

An `en` article already sits in `apps/web/content/blog/en/` as a worked example. It is
inert — unread and unvalidated — until step 1.

## Access model (settled)

- **Guests: a name, and nothing else.** No passcode, no login, no account. One
  field, once per device, and it is not friction for its own sake — a roll of
  film has to belong to somebody, and the gallery credits each photo to the
  person who took it. Everything past that is the participant session
  (`apps/web/lib/participants.ts`).
- **Host: Supabase Auth, magic link or Google.** Two ways in, one account:
  the same email address reaches the same `auth.users` row whichever button a
  host presses, so there is no "sign up or sign in?" fork and no second
  identity to reconcile. Google is a Supabase dashboard setting rather than an
  environment variable, so unlike Stripe there is nothing in the app that can
  tell whether it is switched on — enable the provider **before** deploying,
  or the button reaches Supabase's own error page. `docs/google-sign-in.md` is
  the runbook. Only `/host` is protected. Every event has an `owner_id`, and RLS scopes host reads and writes to `owner_id = auth.uid()` — a signed-in user who owns nothing sees nothing. This is ownership scoping, **not** the multi-tenant dashboard ruled out below.
- **Roles: `user` and `admin`.** Every signup gets a `profiles` row with `role = 'user'` (created by a trigger on `auth.users`), which changes nothing — ownership scoping above is still what governs them. `admin` is the operator: `public.is_admin()` is OR'd into every host policy on `events`, `photos` and the storage bucket, so an admin reads and writes every album, and an admin-owned event is exempt from the upload cap. Nobody can promote themselves — `profiles` has no self-update policy, so the role is writable only by another admin or through the service role. Expect `/host` to list **every** event once you promote an account.
- Privacy comes from the URL being unguessable and unindexed — add `noindex` to event routes. Photo files are public objects at unguessable, unlistable paths, so the same holds one level down: knowing a path is holding the photo, and nothing anonymous can discover one. The slug is therefore the whole lock: ten characters from a 30-character alphabet (`k3f9x7ab2m`, ~5.9e14), cryptographically random. It was six while a readable name stem sat in front of it — the stem was quietly carrying part of the guess, so removing it and keeping six would have made albums enumerable. Only `generateEventSlug()` may mint one.

## Data model (settled)

Details, DDL, and RLS live in `.cursor/skills/ourfilm-supabase/SKILL.md`. Shape:

- **`events`** — `id`, `slug` (unique), `event_name`, `cover_path` (nullable),
  `capture_start_at` / `capture_end_at` (the window the camera works in; both
  required, `end > start` enforced by a check constraint), `time_zone` (IANA
  name, stored beside the UTC instants because an offset is not a zone),
  `reveal_mode` (`instant | event_end | custom`), `reveal_at`,
  `shots_per_participant` (`5 | 10 | 16 | 24 | 36`, default 24, enforced by a
  check constraint), `guests_can_view`, `post_event_uploads_enabled`
  (default false — see Optional after-event uploads), `owner_id` (→ `auth.users`),
  `creation_key` (nullable uuid; unique per owner where present — the create
  flow's idempotency key, see below), `created_at`, `updated_at`

  **`reveal_at` is materialised, never computed per read.** A trigger
  (`events_resolve_reveal_at`) resolves it on every write: `instant` →
  `capture_start_at`, `event_end` → `capture_end_at`, `custom` → the chosen
  instant. So moving `capture_end_at` on an `event_end` event moves the reveal
  with it and no caller has to remember, and every reader is a plain
  `now() >= reveal_at`. Nothing schedules anything — the gallery opens because a
  request arrives after that instant, which is the only mechanism Vercel offers
  without a background worker.

  There is deliberately **no constraint** forcing `reveal_at >= capture_end_at`.
  There was one, and it silently broke "Galéria megnyitása most", which reveals
  while the camera is still running. That rule is a _form_ validation — it lives
  in `setReveal` and `validateEventDraft`, both of which can explain a refusal.

  Both directions of the `datetime-local` conversion live in `apps/web/lib/format.ts` and
  take the **event's own zone**, never the browser's or the server's — a
  `datetime-local` value carries no zone, and Vercel runs UTC, so resolving one
  there would move every window two hours off what the host typed.

- **`participants`** — `id`, `event_id`, `display_name`, `session_token_hash`,
  `user_id` (nullable → `auth.users`), `joined_at`, `last_seen_at`, unique on
  `(event_id, session_token_hash)` and on `(event_id, user_id)` where present.

  A guest's identity is a random 32-byte token in an **httpOnly** cookie; only
  its SHA-256 is stored. `httpOnly` is the load-bearing part — the cookie decides
  how many photos someone gets, and a value the page can read is a value the page
  can forge. The old `ourfilm_name` cookie was written by client JS and gated
  nothing, which is why it could be.

  RLS on, **no anon policies at all**. Joining goes through `join_event`, which
  takes `for update` on the event row before counting, so five parallel joins on
  a free event cannot produce six participants.

  **`user_id` is the host shooting their own event, and nothing else yet.** A
  photo belongs to a participant, so a host with a camera is one — but they hold
  no cookie (it is path-scoped to `/e/<slug>`, and a Server Action posts to the
  path of the page that owns it, so nothing under `/host` receives it). They are
  recognised by the session they already have: `host_participant` resolves the
  row from `auth.uid()` after ownership has been checked, and the row's token
  hash is random and never leaves the server. Deriving that hash from the user id
  was rejected — the guest path hashes whatever raw token is in the cookie, and
  `httpOnly` stops JavaScript rather than the person holding the browser, so a
  derivable hash would let anyone who learned a host's user id become them.

  **Every guest count reads `user_id is null`** —
  `event_participant_count_capped`, `event_participant_quota`,
  `owned_events_with_previews` and `getGuestParticipantCount`. The host is not a
  guest, so a free event still admits five of them after the couple has taken a
  photo. Revisit all four before that column ever holds anything but the owner.

- **`photos`** — `id`, `event_id`, `participant_id` (**not null** — an
  unattributed photo is one that consumed nobody's shot), `status`
  (`pending | ready`), `idempotency_key` (unique per participant),
  `storage_path`, `thumb_path`, `view_path`, `hidden_at` (moderation),
  `deleted_at`, `width`, `height`, `byte_size`, `mime_type`, `taken_at`,
  `reserved_at` (nullable; set when an expired reservation is re-claimed),
  `created_at`

  **A photo row is never hard-deleted, and `deleted_at` is why that rule
  survived getting a host-facing delete button.** `participant_shots_used`
  counts photo rows, so removing one hands the guest their frame back — a host
  would have found a way to deal out extra film, and "no preview, no retakes"
  would stop being true for anybody whose photo was tidied away. So a delete
  removes the three storage objects, purges them from the CDN, and writes
  `deleted_at` and `hidden_at`; the row stays, still `ready`, still counted. It
  is the same thing `pnpm takedown <photo-id>` has done for the operator since
  the bucket went public.

  Only two readers need the new column, and that is not luck: every
  guest-facing RPC already gates on `hidden_at is null`, which the delete sets.
  The moderation grid and the album export read the table directly and
  deliberately include hidden photos, so `getAllEventPhotos` and
  `loadExportPhotos` are the two that say `deleted_at is null`. A third reader
  of `photos` needs the same clause.

  **The shot limit is atomic, and this is how.** `reserve_shot` takes
  `for update` on the _participant_ row, checks the window and the count, and
  inserts a `pending` row with all three paths. The server action then mints
  three signed upload URLs; the browser PUTs straight to Storage; `commit_shot`
  flips the row to `ready`. The lock is held for microseconds rather than across
  a 2MB upload on venue wifi, and it serialises only that one guest's own
  concurrent captures — locking the event would serialise every guest at the
  party.

  A `pending` row stops counting after `shot_reservation_ttl()` (10 minutes)
  — measured from `reserved_at`, or `created_at` when that is null — so a
  failed upload costs no frame and nothing has to be swept. Retrying with the
  same `idempotency_key` re-claims the same frame instead of spending another.

  **An expired reservation is re-checked before it goes any further**
  (`20260927171746`). It used to be able to commit after its frame had been
  spent again, so a guest who waited out the TTL could keep reserving past the
  roll. Now both doors check: `reserve_shot`, replaying an expired row,
  refuses `no_shots` if the roll is full and otherwise stamps `reserved_at` so
  the row holds a frame again; `commit_shot` takes the same participant lock
  and refuses an expired pending row the same way, for a caller who skips the
  replay. `created_at` is never bumped — it is the export's sort fallback for
  a photo without EXIF. `release_shot_by_capture` hands a frame back at once
  when the queue discards a stored shot, which holds only its capture id.
  Hidden photos **do** count: `hidden_at` is moderation, not deletion, so
  refunding on hide would make hiding a way to shoot forever.

**Guests never read these tables directly.** The anon key is public, so any table `anon` can `select` is a table anyone can list — a permissive read policy on `events` would hand out every album's slug and make the unguessable URL pointless. Guest reads go through `security definer` functions keyed on the slug or event id (`event_by_slug`, `event_photos`); the host area reads the tables directly under ownership policies. Details in the Supabase skill.

- **`profiles`** — `id` (→ `auth.users`), `role` (`user` | `admin`), `created_at`. One row per account, written by a trigger at signup. Read it through `apps/web/lib/roles.ts`, never inline.

- **`purchases`** — `event_id`, `owner_id`, `stripe_checkout_session_id` (unique), `stripe_payment_intent_id`, `stripe_customer_id`, `amount_minor`, `currency`, `status` (`pending` | `paid` | `refunded` | `failed` | `expired`), `created_at`, `paid_at`, `refunded_at`, `failed_at`, `expired_at`. A ledger, not a flag: every terminal Checkout outcome remains explainable, which is why `getEventPurchase()` sorts on `paid_at` before `created_at`.

- **`event_grants`** — why an event is uncapped without a payment: `event_id`, `reason` (`early_couple` | `operator`), `granted_by` (nullable — the CLI has no `auth.uid()`), `note`, `granted_at`, `revoked_at`. A ledger like `purchases`: revoking sets `revoked_at`, and a partial unique index on `event_id where revoked_at is null` allows one _active_ grant while keeping the history. RLS on with no policies at all, and `revoke all … from anon, authenticated` by name — a host must not be able to grant themselves anything.

- **`stripe_checkout_attempts`** — one short-lived reservation per event. The host-only `reserve_event_checkout` RPC atomically returns one attempt id and canonical terms-acceptance timestamp to concurrent callers; that attempt id is the Stripe idempotency key. The table has RLS and no policies, so hosts cannot list or edit reservations directly. After 45 minutes a new request rotates the attempt and creates a fresh Checkout Session.

- **`stripe_webhook_events`** — `id` (Stripe's `evt_…`), `type`, `received_at`, `processed_at`. Idempotency plus an audit trail. RLS on with no policies at all: only the service role reaches it.

- **`event_emails`** — the host lifecycle outbox, one row per
  `(event_id, kind, scheduled_at)` where `kind` is `created` | `upcoming` | `ended`: `capture_end_at` and `scheduled_at` (the
  schedule the row was queued against), `snapshot` (locale, event name, slug,
  recipient, photo count — frozen at queue time), `payload` (the exact provider
  body, written before the first request), `attempts`, `next_attempt_at`,
  `sent_at`. RLS on with **no policies at all**, `revoke all … from anon,
authenticated` by name, and both RPCs (`event_email_due_at`,
  `claim_event_email`) are service-role only — the row holds a recipient's
  email address, so a host must not be able to read another host's outbox, or
  their own. Cascades with the event.

  Creation confirmations also have a unique index on `event_id` where kind is
  `created`. An after-insert trigger queues them atomically; no existing events
  are backfilled. Their snapshot is populated from current settings at the
  first claim and frozen once a provider payload exists. Editing or reopening
  an event never queues a second creation confirmation. They use the same
  sweep and retry limits as the scheduled mail.

  `claim_event_email` queues and leases in one call: it inserts every row that
  has come due in the last 12 hours, then takes exactly one unsent row under
  `for update … skip locked`. Two guards on the re-claim are the load-bearing
  ones — for reminders/follow-ups it re-checks `capture_end_at` and the recomputed schedule against the
  live event, and the recipient against `auth.users` — so a rescheduled event
  or a changed email address suppresses the queued mail instead of sending a
  lie. The 23-hour ceiling is not arbitrary: Resend retains an idempotency key
  for 24 hours, and a replay past that is a second email rather than a retry.

  **The unique key carries `scheduled_at`, and that is the whole reschedule
  story.** Keyed on `(event_id, kind)` alone, a reminder sent for a date the
  host later moved away from was the only one that event would ever get — and
  moving the end forwards is how a host reopens a closed camera, so that is an
  ordinary flow rather than an exotic one. Per schedule, the abandoned row is
  suppressed and kept as history while the new date queues in its own right
  when its time comes. The 12-hour eligibility window is the only bound on how
  often that can repeat, which is enough: moving a date later never fires
  immediately, because the new reminder time is still in the future.

  **The body is frozen before the first request, and that is the point.** A
  redeploy, a late photo or an edited event must not change what a replayed
  idempotency key sends. `payload` is written and confirmed before the POST;
  if that write fails, nothing is sent.

- **`album_exports`** — one prepared album archive per row: `event_id` (cascade), `status` (`queued` | `processing` | `ready` | `failed` | `expired`), `source_hash` (over ids, `hidden_at`, `taken_at`, `created_at`, uploader name and zone, so a hide after an export never serves the stale ZIP), `photo_count`, `estimated_bytes`, `byte_size` (what Storage reported, never what the worker said), `storage_path`, `missing_count`, `attempt_count` (four claims is the budget), `next_attempt_at`, `locked_at` / `locked_until` (the lease), `tus_upload_url`, `notified_at` / `notify_attempts`, `last_error_code`, timestamps. One in-flight row per event by partial unique index. RLS on with no policies; every RPC (`request_album_export`, `album_export_status`, `claim_album_export`, `heartbeat_album_export`, `complete_album_export`, `fail_album_export`, `sweep_album_exports`) is service-role only. The host reaches it only through their own page after an ownership check; the worker only through `/api/exports/*` behind `EXPORT_WORKER_SECRET`. `20260909110000` also schedules two `pg_cron` jobs: the SQL sweep every minute and the HTTP sweep every five.

Storage layout: `event-photos/{event_id}/{photo_id}.jpg` plus `_thumb.jpg` and `_view.jpg` beside it, and `{event_id}/cover-{uuid}.jpg` for the cover (a fresh id per upload, because on a public bucket the URL is the CDN cache key and an overwrite under the same key serves the old bytes for an hour; events from before September 2026 keep a `cover.jpg`). Storage policies key on the **folder** (the event id) and never on the filename, so a new derivative needs no policy change.

**The bucket is public, and a photo URL is a pure function of its path.**
`apps/web/lib/photo-urls.ts` builds `/storage/v1/object/public/…` from the path with no
signature, no expiry and no round trip, so every viewer at a wedding shares one
cache key per object. It was private from August to September 2026, with every
read signed; that over-credited the bucket. The reveal is enforced by
`event_gallery_by_slug` withholding paths until `now() >= reveal_at`, and
signing them afterwards only guarded a 122-bit uuid path behind a slug that had
already let the visitor in — at the cost of a Storage round trip per grid, a
URL per viewer, and a broken image whenever a signature expired mid-session.
`docs/public-cdn-and-export-worker.md` records the trade in full. Three things
were knowingly given up: a leaked photo URL works for ever; hiding a photo
removes it from the app and not from the CDN, so an actual takedown is
`pnpm takedown <photo-id>` (removes the three objects, keeps the row, sets
`hidden_at`); and a guest can reach their own master before the reveal by
editing `_thumb` out of a URL `my_frames` returned. What was **not** given up:
the bucket cannot be listed (below), and no anonymous request can find out
what paths exist.

**Before the reveal the album is a wall, and a tile carries no detail.** The
guest page draws the locked gallery from `event_developing_gallery_by_slug`
(`20260914120000`, `20261027213046`): each tile is an uploader name, a 32-bit
seed hashed from the photo id and the photo's **sketch**, plus the total —
newest 24, only while `now() < reveal_at` and `guests_can_view`. Never an id
or a path: either one beside the event id the page already holds is the photo.
That is why a tile is never a CSS-blurred thumbnail — a blurred `thumb_path`
would put every guest's photo one long-press away before the reveal.

The sketch is a ThumbHash (`apps/web/lib/sketch.ts`, `photos.sketch`): about
25 bytes of low-frequency colour and layout, computed on the uploading phone
from the bitmap `prepareStoredShot` already holds, sent with `commit_shot`
and drawn as a ~32px image under a blur. There is no detail in it to recover,
which is the whole reason it may cross the reveal line when a thumbnail may
not. It is optional at every step — photos from before it, a resume that
skipped the decode, a phone whose canvas refused — and a tile without one is
the seeded wash of the palette (`apps/web/lib/developing-wash.ts`).
`commit_shot` drops a malformed sketch rather than refusing the photo, and a
replay without one keeps the stored one. `apps/web/tests/db/developing-gallery.test.ts`
pins the shape; a new column on that function needs the same scrutiny.

**Guests hold no direct write access to Supabase at all.** Both anon insert
policies — on `photos` and on `storage.objects` — are gone. Uploads go to signed
upload URLs minted by `reserve_shot`'s server action and bound to one exact path
the database has already agreed to, so a guest cannot choose where bytes land,
cannot write to another event's folder, and cannot write without first being
granted a frame. There is still deliberately **no anon select policy** on
`storage.objects`: one scoped to the bucket would let anyone list every event id
and photo id in the system.

**Three renders, one per job. Never serve a bigger one than the job needs.** The client already holds the decoded bitmap during upload, so producing all three there costs a resize each rather than another decode.

| Render         | Size          | Used by                               |
| -------------- | ------------- | ------------------------------------- |
| `storage_path` | 3200px / q90  | ZIP export, print. Nothing on screen. |
| `view_path`    | ~1600px / q85 | Lightbox                              |
| `thumb_path`   | ~400px / q80  | Gallery grid, moderation grid         |

Both downscales exist because of measured cost on a phone, not tidiness. Tiling master files at 200px would have one guest pull the better part of a gigabyte to scroll a 600-photo album. And the lightbox showing the master decoded the whole thing — 12.6 megapixels and roughly 50MB of bitmap under the old 4096px cap — per swipe, to fill a screen about 1200px across; that was the second-largest source of device heat in the product.

## Billing (settled)

**One-time purchase per event: 12 900 Ft to a Hungarian billing address, 39 USD
to any other supported one.** No subscription, no per-guest fee. The host
confirms a billing country on the billing card or the post-save checkout screen;
the server validates it (`checkBillingCountry`) and derives both the Stripe
Price and the settlement from it. The interface language, `events.locale`, IP
and anything else the browser sends decide neither.

What the field _starts on_ is a separate, smaller question with one answer,
`initialBillingCountry` in `apps/web/lib/billing-country.ts`: a country the
host confirmed before, otherwise Hungary only when the profile language is
Hungarian **and** the request comes from a Hungarian IP, otherwise empty.
Either signal alone guesses wrong across the settlement boundary — a
Hungarian on a VPN, a visitor to Budapest — so neither preselects anything by
itself, and an IP never preselects another country.

- **Supported markets** are Hungary plus Managed Payments' cross-border
  tax-coverage list (`MANAGED_PAYMENTS_COUNTRIES`), not every country Link can
  take a card from. Another country is refused before Checkout.
- **Hosted Checkout cannot lock the billing country** — no parameter restricts
  billing-address countries and there is no server hook before payment, and
  the Elements `confirm` gate is not available to Managed Payments. So a buyer
  who crosses the HU / non-HU boundary on Stripe's page is caught by the
  webhook, recorded as `purchases.reconciliation_reason`, and never invoiced,
  refunded or re-routed automatically. `claim_purchase_invoice` refuses a
  flagged row; clearing the reason is a person's decision.

- **The free tier is a _participant_ cap, not a photo cap:** an event is free for
  up to **5 distinct guests** (`public.free_participant_limit()`). The host's own
  participant row is excluded from every count — see `participants` in the data
  model — so shooting your own wedding does not cost you a guest. Every
  guest gets the host's chosen roll of 5/10/16/24/36 frames either way — what
  paying buys is more guests. Five friends shooting 36 frames each is a
  legitimately free event.
- **Enforced in `join_event`**, under the `for update` lock on the event row, so
  the cap holds under concurrent joins. A guest who has **already** joined is
  never turned away once the cap fills — their session predates the limit, and
  revoking it mid-event is the worst possible moment to tell someone the host has
  not paid.
- **A capped guest is shown no checkout.** They get "Az esemény elérte a
  résztvevői keretet" and are told to ask the organizer. A wedding guest holding
  a phone cannot fix this, and asking them to pay for the couple's album is the
  wrong sentence to put in front of them. The upgrade is the host's, and they
  reach it in two places: the billing card in settings, and the checkout screen
  a paid draft lands on after saving. Both go through `startEventCheckout` and
  `createEventCheckoutUrl`.
- **Checkout is a redirect** to Stripe's hosted page (`mode: 'payment'`). No card
  data touches this app — the difference between SAQ A and a compliance project.
- **Only the webhook marks a purchase paid.** `?checkout=success` proves nothing:
  a host can type it, and a host who closes the tab on Stripe's success page
  still deserves their album. `purchases` has no update policy at all, so the
  service role is the only writer of `status = 'paid'`.
- **A comped event is an `event_grants` row, never a hand-written `paid`
  purchase and never a 100% Stripe coupon.** Both shortcuts were considered and
  rejected: `purchases.stripe_checkout_session_id` is `not null unique`, so
  faking a payment needs a fabricated session id and puts phantom revenue in
  the one table that has to stay explainable at invoicing time; and a
  fully-discounted Checkout Session completes with
  `payment_status = 'no_payment_required'`, which the webhook deliberately
  ignores — the couple would pay nothing and stay capped — besides being a
  bearer token that is unlimited guests for anyone it leaks to.
- **`public.event_plan_source()` is the single answer to "why is this
  uncapped".** It returns `'paid' | 'early_couple' | 'operator' | 'admin' |
null` — the grant's own `reason`, not a flat `'grant'`, because an Early
  Couple comp and an operator unlock are not the same sentence to put in front
  of a host. `event_is_full_plan()` is now just a null check over it, so
  `join_event`, the guest state view and the checkout guard picked the new
  clause up without changing. `apps/web/lib/plan-copy.ts` turns it into the host's line;
  a comped event must never read "Kifizetve — 12 900 Ft".
- **Granting is `pnpm grant <slug> [--reason …] [--note …]`** — a CLI over
  service-role-only RPCs (`grant_event_plan`, `revoke_event_plan`), because
  there is no operator console and a grant should need the service role rather
  than a session. Idempotent: a second run reports the first run's grant.
  `--revoke` is an **emergency lever, not a lifecycle step** — the predicate is
  consulted on every join, so revoking mid-wedding starts turning guests away.
  In particular, never wire it to an `early_couple_applications.status`
  transition: that column moves to `completed` after the wedding and would
  re-cap a live album.
- **Admin-owned events are never capped**, which is how the operator runs the
  pilot wedding without charging themselves.
- **Hungarian billing addresses are sold directly; every other one through
  Managed Payments.** `settlementFor()` in `apps/web/lib/settlement.ts` is the
  one place that decides, keyed on the confirmed billing country that also
  picks the Price, and gated by `OURFILM_HU_DIRECT` — off, a Hungarian buyer
  stays on Managed Payments and nothing is invoiced.
  A non-`HU` country keeps `managed_payments: { enabled: true }` — Link, LLC is
  merchant of record and issues the document. `HU` is an ordinary
  Stripe charge with **OurFilm as seller of record**, because Managed Payments
  does not currently do Apple Pay on HUF and a phone-first product cannot give
  up one-tap payment. The stored `purchases.settlement` (`managed` | `direct`)
  is what every later reader consults; deriving it from the currency would be
  a guess.
- **Invoicing is built, for the direct path only.** A Hungarian sale is
  invoiced through Billingo's REST API v3 (no npm package; `X-API-KEY` against
  `https://api.billingo.hu/v3`), which also does the NAV Online Számla report.
  The sale is **alanyi adómentes**: the line carries `vat: 'AAM'`, the
  12 900 Ft is the gross and the whole of it, and `/hu/aszf` and `/hu/arak` say
  so. Crossing the exemption threshold changes `lib/billingo/client.ts`,
  `DIRECT_SALE.vatStatus` and that copy in one commit — ask the accountant
  first. A Managed Payments purchase is **never** invoiced here; Link already
  issued that document, and `purchases_managed_not_invoiced_check` enforces it.
- **An issued Hungarian invoice cannot be withdrawn, only cancelled**, so
  issuing twice is worse than issuing late. Three guards, and all three are
  load-bearing: `purchases.id` is minted at checkout and sent as Billingo's
  `vendor_id`; every attempt probes `GET /documents/vendor/{id}` before
  creating anything, because a timed-out `POST /documents` may still have
  worked; and `claim_purchase_invoice` holds a five-minute lease so the webhook
  and the sweep cannot both proceed. The storno path has no vendor probe —
  Billingo will issue a second storno happily — so
  `claim_purchase_invoice_cancellation` is the only thing stopping two refund
  deliveries producing two cancellations.
- **`purchases.id` is the `reserve_event_checkout` attempt id, not a fresh
  uuid.** Concurrent callers share one Stripe idempotency key, and Stripe
  refuses a key replayed with different parameters — so a `randomUUID()` in the
  metadata would break every second tab.
- **Billingo never fails the webhook.** `ensureBillingoInvoice` and
  `cancelBillingoInvoice` return a status instead of throwing, the way
  `sendExportReadyEmail` does. A 500 there would leave `processed_at` null and
  have Stripe re-run the _payment_ handler for three days over an invoicing
  outage. `/api/invoices/sweep`, on a five-minute `pg_cron` job, owns the
  retry, backing off to an hour and never giving up — an invoice silently
  dropped is worse than an alert that keeps firing.
- **`checkoutIsConfigured(locale)` (`apps/web/lib/checkout-readiness.ts`) is the
  gate, and it is locale-aware on purpose.** `hu` needs Stripe _and_ Billingo;
  `en` needs only Stripe. ANDing the two would switch off English checkout on
  every preview and dev machine with no Billingo keys.
- **The purchase now outlives the album.** `purchases.event_id` and `owner_id`
  are `on delete set null` rather than cascading, because an accounting record
  has to survive a deleted event or account and the billing snapshot on the row
  is self-contained. Every Session handler therefore looks the row up by
  session id first and updates it in place; `sessionIdentity` is only reached
  when no row exists.

Nothing about the Stripe integration changed in the pivot — only the predicate it
gates. `event_upload_quota` (photos) became `event_participant_quota`
(participants); `event_has_unlimited_uploads` became `event_is_full_plan`.

Key files: `apps/web/lib/stripe/*` (`checkout.ts` builds the session for both entry
points and both settlements), `apps/web/lib/billing.ts`, `apps/web/lib/pricing.ts`
(the displayed price, in one place), `apps/web/lib/checkout-readiness.ts`,
`apps/web/lib/roles.ts`, `apps/web/app/api/stripe/webhook/route.ts`,
`apps/web/app/host/events/[slug]/billing-actions.ts`,
`apps/web/components/host/billing-card.tsx`,
`apps/web/app/(product)/host/events/[slug]/checkout/page.tsx`.

Invoicing: `apps/web/lib/billingo/*` (`env.ts`, `client.ts` over the v3 REST API,
`invoicing.ts` for the state machine), `apps/web/lib/billing-details.ts` (the zod
snapshot built from the Stripe Session), `apps/web/app/api/invoices/sweep/route.ts`,
`supabase/migrations/20260910140000_billingo_invoicing.sql`, and the runbook in
`docs/billingo-hungarian-checkout.md`.

**`/hu/arak` and `/en/pricing` mirror this model.** They present one paid event rather than a
three-tier SaaS table: up to five participants are free, one payment admits
unlimited participants, and every participant still has the host's chosen roll.
The page remains `noindex` while `hasRealCompanyDetails` is false.

## MVP scope

**Building:**

1. Guest event `/e/[slug]` — one-field join, compact event status, share action,
   native camera via `capture="environment"`, and reveal-gated photos on one page
2. Admin `/host` — four-step create flow, QR, moderation, early reveal,
   **ZIP download of the whole album**
3. QR code generated from the final event URL

**Not building — flag it and ask first, never start it:**

- App Clip / native app
- Photographer or multi-tenant dashboard, per-client branding
- Token system, revenue share (**payments and Hungarian invoicing are built**)
- Guest accounts or mandatory registration
- **Film filters / Original-Vintage-B&W selector.** Deferred deliberately, not
  forgotten — a later phase.
- Retake, in-camera preview, or an editor
- Video, audio guestbook, live slideshow, RSVP
- Leaderboard, recap, gamification, analytics, referral
- Marketing email, and any lifecycle mail beyond the four that exist. Those
  four are the album-ready mail from the export worker and the three host event
  emails (`docs/event-emails.md`) — a creation confirmation, a reminder two days
  before the close and a thank-you the morning after. They are the whole list:
  each is tied to an instant in one event's own life, each is sent once, and
  none of them is a sequence, a digest, a re-engagement nudge or a product
  announcement. Another needs an argument of the same weight as the cron
  paragraph below, and asking first
- **Translated UI copy.** The _architecture_ is multi-locale (see Locales);
  actually writing and maintaining an English site is a separate decision.
- Realtime gallery updates (Supabase Realtime) — guests refresh
- **Background upload while the tab is closed.** Not achievable without a
  native shell, and not by a service worker either: iOS Safari has no
  Background Sync. Resuming _in the page_ is built — see The upload queue.
- Long-running requests on Vercel. The reveal is computed at request time
  precisely so no function has to wait. The one job that cannot fit a
  function — zipping a whole wedding — runs on the Railway worker in
  `apps/worker`, and its housekeeping is two `pg_cron` jobs. There is now a
  third, `invoices-sweep-http`, and it had to make the same argument: Stripe
  stops retrying a webhook after three days, a Billingo 402 cannot be cleared
  by retrying inside the hour, and a host who paid without receiving an
  invoice is a legal problem rather than a degraded feature.

  There is now a fourth, `event-emails-sweep-http`, and its argument is that
  the scheduled host emails are the only thing in the product that has to happen at
  a wall-clock instant rather than when a request arrives. Every other
  deadline here is resolved lazily on read — that is the whole point of
  materialising `reveal_at` — but a reminder is worthless the day after, and
  nobody visits a page to trigger their own reminder. Vercel Cron was the
  cheaper option and was not taken: the schedule belongs beside the state it
  reads, the Vault credentials and the sweep pattern already exist, and a
  fourth scheduling mechanism would be a worse trade than a fourth job.

  Nothing else may grow a worker or a schedule without an argument of that
  weight.

**Reversed by the pivot.** Per-guest shot scarcity, delayed reveal and a
capture-window were all on this list before, and the Once review had explicitly
rejected the first. They are the product now. Film filters are the one item from
that group still deferred.

## Build order

Phases 1–5 of the original album build are superseded by the pivot. What exists
now, in the order it was built:

1. Schema reset + `participants` + reveal trigger (`20260824174541`)
2. Guest RPCs: join, reserve/commit/release, state, gallery (`20260824174542`)
3. Private bucket (`20260824174543`)
4. `apps/web/lib/` domain layer: `camera.ts`, `participants.ts`, `capture.ts`,
   `photo-urls.ts`, `event-copy.ts`
5. Guest surface: join → camera → gallery
6. Admin: create flow, dashboard, settings, early reveal
7. Tests, then real-phone testing and QR printing

## Photo quality policy (settled — the landing page depends on it)

Compress **client-side before upload**, in the browser, straight to Supabase Storage:

- **3200px bounding box, JPEG quality 0.90.** About 7.7MP for a 4:3 frame: A4 at ~270ppi and a full-bleed 30x30cm photo-book page at 240ppi, which is every print a wedding album realistically gets. Below ~85% JPEG drops data exponentially and skin tones go muddy in dim venues; 90% is visually indistinguishable from higher and keeps a 48MP iPhone photo at roughly 1.5–2.5MB instead of 8MB. Print-ready for the couple, fast on congested venue wifi. **It was 4096px at q0.92 until September 2026** — nearly a 12MP phone's native frame, at a size nobody prints, and the master was the PUT that timed out on slow venue wifi. Events created before then keep their larger masters; nothing reads the dimensions.
- **HEIC must be converted in the browser.** Only Safari can read HEIC; Chrome, Edge, and desktop break on it. Use `heic-to` (lightweight, libheif 1.18) rather than `heic2any` (600KB+ of WASM), and **dynamically import it only when an HEIC file is detected**.

Full pipeline in `.cursor/skills/ourfilm-upload/SKILL.md`.

## Landing page promises

The homepage and pricing page describe the **disposable-camera product**. These
claims are live and load-bearing:

- **ZIP download of the whole album** (the FAQ's `Letölthetők a képek?`) —
  works. It was cited here as `benefits.tsx` for a while, which was already
  wrong — that section only ever held a heading and one sentence — and became
  wronger when the marketing page stopped rendering it.
- **High-resolution, print-ready photos** (the FAQ) — satisfied
  by the 3200px/90% policy above. The pitch is "chat apps crush your photos, we
  don't", which stays true; never re-add claims of literally uncompressed
  originals
- **Private, unindexed album** (FAQ) — event routes are `noindex`, which
  photos a guest is told about is decided by the reveal-gated RPCs, and the
  bucket cannot be listed. Photo files themselves sit at public, unguessable,
  unexpiring addresses; the privacy notice says so in both languages, and
  nothing may claim "private storage" again
- **Host can hide unwanted photos** (FAQ) — `hidden_at`

- **Up to five participants are free; the paid event admits unlimited
  participants** (`/hu/arak`, and the homepage's counting row and FAQ) — enforced in
  `join_event`
- **Every participant gets the host's chosen 5/10/16/24/36-shot roll** — paying
  never removes the per-person format
- **No preview and no retakes** (the homepage FAQ and phone mocks, the guest event page's
  empty-roll notice, the join ticket) — this is the format rather than a feature, and
  it is true in the sense a guest reads it: there is no preview surface, and
  `reserve_shot` spends a frame per shutter press whatever anyone does with a
  URL. It is a property of the UI, not of the system: since the bucket went
  public a guest who edits `_thumb` out of a film-strip URL can fetch their own
  master early. Nobody is stopped from doing that, and nothing is built to
  invite it. It moved onto the landing page in the "Ticket & Roll" pass; it had
  always been what the product does and was never stated where someone
  deciding whether to use it would read it.
- **No app and no sign-up for guests** (the homepage hero, the join ticket) — the guest
  flow is one name field and an httpOnly cookie; there is no account to make

Do not advertise unlimited photos or camera-roll upload. Gallery upload
exists only as the host's opt-in 24-hour after-event window, spends the same
roll, and is not a marketing claim.

If a change would falsify a claim that is still true, either honor it or update
the Hungarian copy in the same change.

## Conventions

- `apps/web/components/site/*` marketing sections · `apps/web/components/event/*` guest-facing event UI · `apps/web/components/host/*` host-area UI · `apps/web/components/ui/*` shadcn primitives
- Files kebab-case; components named exports (`export function EventHeader()`), no default exports except App Router pages/layouts
- Server Components by default; add `'use client'` only for state, refs, or browser APIs
- Shared logic in `apps/web/lib/` (`apps/web/lib/slug.ts`, `apps/web/lib/supabase/*`); never duplicate a helper across components
- The camera's rules live in `apps/web/lib/camera.ts` as **pure functions taking `now`** —
  the server computes them to decide what is allowed and the client to decide
  what to draw, and the two must never disagree. Nothing there reads a clock of
  its own. Guest-facing Hungarian for event states lives in `apps/web/lib/event-copy.ts`,
  so the join state, camera action and photo section cannot describe the same
  event differently.
- Import alias `@/*` from the repo root

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
