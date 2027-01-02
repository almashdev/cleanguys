# CleanGuys app: store listing words

The words live in one place, the store pack that the stores read: `apps/cleanguys-native/store/ios/en-CA/*.txt` and `apps/cleanguys-native/store/android/en-CA/*.txt`, with the review notes in `store/review_notes.txt`, the screenshot list in `store/screenshots.json` and the pictures in `store/screenshots/<device>/` (drawn again by `scripts/store-shots.mjs`). Check them with `node node_modules/@almash/kit/bin/native-store-check.mjs`.

- Written in CleanGuys' voice. No other brand's name appears.
- Apple guideline 4.3: every screen is native (booking, signing, jobs, crew offers and clock, alerts, unlock), not a web wrapper.
- The icons and the feature graphic are drawn from the brand's logo file by `node scripts/icons.mjs` in `apps/cleanguys-native`.

## Console answers

Paste these into App Store Connect and Google Play Console. `app.json` (`ios.privacyManifests`, permissions) says the same to the phone: change both together.

**Seller:** the company that holds the store account (not decided in the accounts yet).
**Category:** App Store: Lifestyle. Google Play: House & Home.
**Age rating:** expected 4+ (Apple) and Everyone (Google). In both questionnaires: no violence, sex, drugs, gambling or open web browsing; yes to messaging with the company (chat). No chat between members of the public.
**Ads:** none. **Advertising ID:** not used. **Tracking:** none. **Sold or shared for ads:** no.
**Encryption (export):** standard HTTPS only, `usesNonExemptEncryption` is false.

### App Privacy (Apple) and Data safety (Google)

All data is encrypted in transit. Used for tracking: none.

| Data | What it is here | Linked to the person | Purpose | Required |
|---|---|---|---|---|
| Name | Quote, contact, account, crew application. Also kept when typed in a form and not sent | Yes | App functionality | Yes, to send a form |
| Email address | Same, and sign-in. Offers by email only after a yes | Yes | App functionality, developer's marketing | Yes |
| Phone number | Forms and account | Yes | App functionality | No |
| Physical address | Service address, crew business address | Yes | App functionality | Yes, for a job |
| Precise location | Crew only, once, at Clock in or Clock out. No background location | Yes | App functionality | No |
| Photos | Quote photos, before and after photos, logo | Yes | App functionality | No |
| Audio (voice) | Staff only, on Speak: the clip becomes text and is not kept | No | App functionality | No |
| Customer support | Chat, contact form, problem reports | Yes | App functionality | No |
| Other user content | Signature and typed name, notes, company documents (insurance, WSIB) | Yes | App functionality | No |
| Other financial info | Crew company's payout bank account. Card numbers are typed on the website only | Yes | App functionality | No |
| Purchase history | Quotes, jobs, invoices and payments of the account | Yes | App functionality | Yes, for a job |
| User ID | Account id | Yes | App functionality | Yes, when signed in |
| Device ID | Push token, and a random id for the chat and the cookie choice | Yes | App functionality | No |
| Crash logs | App errors, with no account, email or long number | No | App functionality | Yes |

Google names: Audio is "Voice or sound recordings", Customer support is "Other in-app messages", Purchase history is "Purchase history", Device ID is "Device or other IDs", Crash logs is "Crash logs".
Service providers that process data for us (not "shared" in Google's sense): email delivery, hosting, Google Firebase (alert delivery), Cloudflare (speech to text and written chat answers), Anthropic (written chat answers).

### Account deletion

In the app: clients, Settings, Your details and delete account, Delete my account. Crew companies, Settings, Company details, payouts and delete account, Delete our account (the fleet portal: Account, Delete our account). Web addresses for Google Play: https://cleanguys.ca/account/settings (clients) and https://cleanguys.ca/subcontractor/onboarding (crew companies). Kept: records of paid work (a client's with the email only; a company's jobs, payouts and signed agreement, with its contact details erased).

### Permissions (words as in app.json)

Camera and photos (quote, job and company pictures), microphone (Speak, staff), location while in use (clock in and out), Face ID (unlock), notifications (asked only when the person turns alerts on).

### Reviewer sign-in (make at submission, never write it here)

A client account with a password, on a mailbox the company owns, holding one booked job, one finished job with an invoice and one open quote. It goes in the stores' sign-in fields. Crew screens sign in by an emailed link only, so the reviewer cannot open them with a password.

The site has no screen that sets a password. Make the account with its password in the sign-in service, on the server, with the site's own service key (both stay in the shell's variables, never in a file of the repo):

```
curl -sS -X POST "https://api.cleanguys.ca/auth/v1/admin/users" \
  -H "apikey: $SUPABASE_SERVICE_ROLE_KEY" -H "Authorization: Bearer $SUPABASE_SERVICE_ROLE_KEY" -H "Content-Type: application/json" \
  -d "{\"email\":\"$DEMO_EMAIL\",\"password\":\"$DEMO_PASSWORD\",\"email_confirm\":true}"
```

Then sign in once with it in the app, and book its jobs with that email.

## Search words

Name "exterior cleaning", subtitle "Window, gutter and snow, GTA", and keywords with eavestrough, pressure and power washing, driveway sealing and yard work: these are the words people in the Toronto area use for each service. Apple joins words across the three fields, so no word is repeated. No place in the results is promised.
