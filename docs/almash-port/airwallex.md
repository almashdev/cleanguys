# Airwallex cards (kit 0.4.9)
- Provider: `PAYMENTS_PROVIDER` defaults to `airwallex` in production. Without keys cards stay off and clients see the e-Transfer steps.
- Env (server only): `AIRWALLEX_CLIENT_ID`, `AIRWALLEX_API_KEY`, `AIRWALLEX_WEBHOOK_SECRET`, `AIRWALLEX_ENV` (`demo` until live).
- Routes: `POST /api/payments/airwallex/confirm` (after the card step, settles the pay link) and `POST /api/webhooks/airwallex` (signed, claimed once per event, refunds and disputes recorded).
- Card box: `src/features/pay/AirwallexCard.tsx` on `/pay/[token]`, brand CleanGuys, descriptor `CLEANGUYS`, customer prefix `CG`.
- CSP: the kit `cspHeader` has no Airwallex option yet, so `src/proxy.ts` adds the Airwallex hosts on `/pay/` paths only (script, connect, frame) and allows `payment` in Permissions-Policy there.
- Owner steps: create the keys in Airwallex, set the webhook URL `https://<domain>/api/webhooks/airwallex` for payment, refund and dispute events, put the four values in the server env, then run one demo card payment.
- Not tested against live Airwallex: no keys yet.
