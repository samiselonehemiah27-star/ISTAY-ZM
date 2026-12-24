# ISTAY ZM

ISTAY ZM is a modern, secure hotel and safari lodge booking application engineered specifically for Zambia. Modeled on TripAdvisor's discovery, bubble-rating, and traveler-review experience, it unifies lodge reservations, national park permits, transfer logistics, AI-powered search, and encrypted identity handling into a single workflow.

## Key Capabilities

- **Unified Zambian Booking Flow**: Combine accommodation nights, optional DNPW National Park conservation permits, and transfer options (`Self-drive`, `4x4 airport pickup`, `River boat transfer`, `Bush charter airstrip`) in one itemized checkout.
- **TripAdvisor-Style Discovery & Reviews**: Five-bubble emerald ratings, Travelers' Choice distinctions, verified reviews, and live traveler review submission.
- **Verified Infrastructure Metadata**: Every property surfaces measured Starlink throughput, 24/7 hybrid solar backup status, and peak wildlife viewing seasons.
- **Live Availability Pulse**: Real-time polling refreshes active browsing counts, recent regional bookings, and live remaining suite counts.
- **AI Hospitality Search**: Natural-language search powered server-side by Gemini (`gemini-helium` via `@google/genai` Interactions API), grounded strictly against verified ISTAY ZM inventory.
- **Dual-Currency & Mobile Money Checkout**: Instant `ZMW (K)` / `USD ($)` switching with tokenized checkout support for MTN MoMo, Airtel Money, Zamtel Kwacha, and 3DS card tokens.
- **Scannable QR Check-In Passes**: Confirmed bookings generate a unique scannable QR boarding pass stored under **My Trips**.
- **Encrypted Identity Vault**: Save your Zambian NRC or Passport locally using Web Crypto `PBKDF2` + `AES-GCM-256` encryption locked behind your own Vault PIN for one-tap checkout autofill.

## Security & Guardrails

- **Prompt-Injection Firewall**: Blocks instruction overrides, script tags, SQL patterns, and malformed payloads before AI processing.
- **Automated PII Redaction**: Strips Zambian NRC numbers (`XXXXXX/XX/X`), `+260` / `09x` / `07x` phone numbers, emails, and card sequences before sending queries to the AI model.
- **Grounded AI Output**: Property IDs returned by AI are strictly intersected against verified server inventory so fabricated lodges or prices cannot appear.
- **Field-Level Encryption**: Guest identity documents submitted at checkout are encrypted server-side with `AES-256-GCM` and returned strictly in masked form.
- **Tokenized Payments & Idempotency**: Generates single-use HMAC payment tokens and supports `x-idempotency-key` deduplication to prevent duplicate charges on unstable mobile networks.
- **Security Headers & Rate Limiting**: Express applies Helmet security headers, `64kb` body size limits, and per-IP rate limits on AI search and booking endpoints.

## Project Structure

- `server.ts` — Express API server with Helmet, rate limiting, Vite dev middleware, and production static serving.
- `server/data.ts` — Verified Zambian hotel/lodge catalog, transfer costs, and initial traveler reviews.
- `server/security.ts` — AES-256-GCM encryption, HMAC tokenization, prompt-injection firewall, PII redaction, and Zod validation schemas.
- `server/aiSearch.ts` — Server-side Gemini Interactions API search router with strict inventory grounding.
- `src/App.tsx` — Responsive editorial storefront, mobile thumb navigation bar, live pulse strip, and view router.
- `src/components/` — `LodgeCard`, `LodgeVisual`, `LodgeDetailDrawer`, `BookingModal`, `AiSearchView`, `TripsView`, `VaultView`, `BubbleRating`.
- `src/lib/` — API client, formatting helpers, and Web Crypto `PBKDF2` + `AES-GCM-256` Identity Vault.

## Environment Variables

Configure these in `.env` or your hosting platform's Secrets panel (never commit real values):

- `GEMINI_API_KEY` — Required for live AI search on `/api/search/ai`.
- `APP_URL` — Public URL where the app is hosted.
- `ENCRYPTION_MASTER_KEY` — Optional 32+ character key for persistent AES-256-GCM server encryption (falls back to an ephemeral in-memory key if unset).
- `WEBHOOK_HMAC_SECRET` — Optional 16+ character secret for HMAC payment token generation and webhook verification (falls back to an ephemeral in-memory key if unset).

## Running Locally

```bash
npm install
npm run dev
```

The app runs on `http://localhost:3000`.

## Building for Production

```bash
npm run lint
npm run build
npm start
```

Set `NODE_ENV=production` along with your `GEMINI_API_KEY`, `ENCRYPTION_MASTER_KEY`, and `WEBHOOK_HMAC_SECRET` environment variables before deploying.
