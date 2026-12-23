# Swiggy Bounty Hunt — Campus Food Pickup & Handover

Peer-to-peer campus food pickup and handover platform built for **Swiggy Food for Thought 2.0** (configured for **Shiv Nadar University Chennai**, extensible to any gated campus).

Built with **React + TypeScript + Vite + Tailwind CSS + Firebase (Auth, Firestore, Hosting, optional Cloud Functions v2)** and a modular read-only **Swiggy MCP** adapter.

- **Live Prototype:** https://swiggy-bounty-snuc.web.app
- **Demo Video (8 min):** [Watch on Google Drive](https://drive.google.com/file/d/1NAmOOLXL82OL6AQqHp-cXyXMwzwx28N2/view?usp=drive_link)
- **Presentation Deck:** [docs/Bounty-Hunt-Swiggy-Food-for-Thought-2.0.pdf](docs/Bounty-Hunt-Swiggy-Food-for-Thought-2.0.pdf)
- **GitHub Repository:** https://github.com/sruthi-builds/swiggy-bounty-hunt

---

## Problem & Solution

Campus access rules often stop delivery partners at the main gate while students are in lectures, labs, or exams. From our campus survey (`n = 46` student respondents):

- **71.8%** collect food from the campus gate or a designated pickup point
- **43.5%** report that delivery partners cannot enter their campus
- **93.5%** say peer collection would be useful or potentially useful
- **56.5%** have avoided ordering or cancelled an order because they couldn't leave class, lab, or other work

**Swiggy Bounty Hunt** bridges that last mile: while a prepaid order is being prepared, a verified student publishes a Bounty (`₹0` fee to the customer). Verified peers on the same campus apply anonymously, the customer picks one based on live rating and completed pickups, the handover is verified via **OTP + live location + sealed-package photos**, and the collector earns Swiggy-sponsored cashback.

---

## Key Features

### Customer Dashboard
- **Publish a Bounty** from a confirmed prepaid order with pickup gate, handover zone, quick chips, instructions, and live reward breakdown.
- **Anonymous & jumbled applicants:** Requests appear with deterministic per-bounty aliases (`Collector #A7`, no names) in shuffled order (`src/utils/anonymize.ts`) so selection is based on live rating, pickup count, and reliability — not arrival order or friend rings.
- **Last 5-minute cutoff:** Live countdown warns if no collector is selected inside the final 5 minutes, prompting self-collection (`I'll Collect Myself`).
- **Live tracking & OTP share gate:** View collector's live GPS status / gate check-in before sharing the 4-digit Pickup OTP.
- **Sealed-package photo proof:** Inspect pickup and handover photographs uploaded by the collector.
- **Confirm receipt & rate:** `Order Received — Confirm Delivered & Rate` (1–5★, optional late **-1★ penalty** flag, comment).
- **Report Missing Food:** File a dispute directly from the active or handover view for Admin review.

### Collector Dashboard
- **Browse available bounties** with pickup/handover route preview, estimated bag weight (`~X.X kg`), cashback payout, and `Reopened` badge when another collector cancels.
- **Collector Mode lock:** Automatically locked while the student has an active own Customer order; unlocks once delivered or cancelled.
- **Cancel-with-reason reopening:** Assigned collectors can withdraw with a reason, automatically reopening the bounty for other verified students (customers can never self-collect their own bounty).
- **Multi-assignment switcher:** Handle multiple accepted pickups cleanly via the Active Pickups switcher bar.
- **Live Location & Gate Check-In:** Toggle browser Geolocation API sharing (with SNU Chennai fallback) and mark `I Reached Gate`.
- **Server-verified 4-digit OTP pickup:** Submit the customer's OTP to mark the order `collected` (verified server-side against `bountySecrets/{bountyId}`).
- **Pickup & handover photo proof:** Upload camera/file photos or use the 1-click `Sample Seal` demo photo.
- **Live earnings & toast:** `Completed Deliveries & Cashback Earned` card, live toast on customer confirmation, and `Completed · +₹X` status pills in `My Applications`.

### Admin Oversight Console
- **Student verification queue:** Approve or reject institutional student ID requests (real institutional `studentId` is one-time editable from `PENDING-ID` and locked thereafter).
- **Live Reward Slabs & Weight Config:** Edit all 5 food-value slabs, monthly cap, max redemption %, expiry days, and cutoff window live.
- **Disputed bounty oversight:** Review missing/damaged food reports and **`Block / Unblock`** collectors (`isBlocked` blocks new applications in Firestore rules).
- **Monthly cap monitoring & delivery log:** Tracks `₹earned`, live `★ avgRating`, pickups against the `10/month` cap, and a full **Completed Deliveries** log table synced directly from delivered bounties.

### Bounty Wallet
- Derives live cashback balance and transaction history on Firebase Spark directly from customer-confirmed delivered bounties (or reads server-written `wallets`/`walletTransactions` when Blaze Cloud Functions are enabled).
- Includes an interactive **20% Cart Redemption Calculator** and full **Reward Rules Panel**.

### Multi-Campus & Demo Readiness
- Pre-configured for **Shiv Nadar University Chennai** (`Main Gate`, `South Gate`, `Hostel A/B/C`, `Academic Block`, `Central Library`, `Food Court`) plus **SNU Delhi NCR** as a second campus config (`src/config/defaultCampus.ts`).
- Full **Local Demo Mode** with pre-seeded campus data when `VITE_FIREBASE_*` keys are blank, and varied sample orders in live Firebase mode.

---

## Dynamic Reward Economics & Wallet Rules

> **Note:** The initial presentation deck describes a flat fixed reward (`₹25`). During prototype iteration, the live app was upgraded to a **dynamic value + approximate weight formula** (still `₹0` fee to the customer, Swiggy-sponsored, and capped at `₹100`) so heavier or larger group orders compensate collectors fairly.

**Formula:** `Final Bounty = min(₹100, Base Food Value Slab + Weight Bonus)`

| Food Order Value | Base Cashback |
| --- | --- |
| `₹0 – ₹249` | `₹15` |
| `₹250 – ₹499` | `₹25` |
| `₹500 – ₹899` | `₹40` |
| `₹900 – ₹1,499` | `₹55` |
| `₹1,500+` | `₹75` |

| Approx. Package Weight | Bonus |
| --- | --- |
| Light (`< 1.0 kg`) | `+₹0` |
| Medium (`1.0 – 1.9 kg`) | `+₹5` |
| Heavy (`2.0 – 3.4 kg`) | `+₹10` |
| Bulk (`3.5+ kg`) | `+₹20` |

Weight is auto-estimated from item quantities, explicit `kg` / `g` / `L` units, and heavy keywords (`estimateOrderWeightKg()` in `src/utils/rewardCalculator.ts`), and can be adjusted with the `0.3 – 6.0 kg` slider when creating a bounty.

**Example payouts:** `₹180` light snack (`0.5 kg`) → `₹15` · `₹420` lunch (`1.4 kg`) → `₹30` · `₹680` combo (`2.5 kg`) → `₹50` · `₹2,200` bulk order (`5.0 kg`) → `₹95`.

**Wallet guardrails:**
- **Monthly cap:** `10` rewarded pickups per collector per month
- **Redemption cap:** Up to `20%` of an eligible Swiggy Food or Instamart cart
- **Expiry:** `30` days rolling FIFO (soonest-expiring lots consumed first)
- **Restrictions:** Non-transferable, no cash withdrawal, prepaid orders only for the pilot

---

## Architecture & Spark vs. Blaze Security Model

The deployed live prototype runs on the **Firebase Spark (free) plan** with hardened Firestore Security Rules (`firestore.rules`). An optional **Cloud Functions v2 (`functions/`)** backend is included for production **Blaze** deployments.

| Capability | Firebase Spark (Live Prototype) | Cloud Functions v2 (Optional Blaze) |
| --- | --- | --- |
| **Student PII isolation** | `users/{uid}` private (owner/admin); `users_public/{uid}` safe fields only | Same |
| **Admin-only blocks & rules** | `isBlocked`, `blockedReason`, `config/rewardRules`, `verificationRequests` strictly admin-only | Same |
| **Pickup OTP verification** | **Server-rule comparison** inside `firestore.rules` (`collectorSubmittedOtp == get(bountySecrets/{id}).data.pickupOtp`); `bountySecrets` stays customer-only (`allow list: if false`) | Adds **failed-attempt rate limiting** & lockout |
| **Wallet, caps & stats** | `wallets`, `walletTransactions`, `monthlyRewardCounters` locked read-only; UI derives live cashback, ratings (`New (0)` until rated), reliability (`-4%` per late delivery), and caps from customer-confirmed `delivered` bounties | Server-authoritative idempotent credits, monthly cap enforcement & FIFO lot redemptions |
| **Swiggy MCP proxy** | Runs in Vite dev middleware (`server/swiggyMcpProxy.ts`) with honest `Mock Fallback` badge when unauthenticated | Production `/api/swiggy-mcp/**` `onRequest` endpoint with `SWIGGY_MCP_ACCESS_TOKEN` secret |

> **Security transparency:** On Spark, `firestore.rules` prevents collectors from reading `pickupOtp` or marking a bounty `collected` with a wrong OTP, and prevents forged wallet/counter writes. However, server-side OTP **attempt rate limiting** and authoritative ledger writes require enabling Cloud Functions v2 on Blaze.

---

## Swiggy MCP Read-Only Integration

The app includes a modular read-only adapter (`src/services/swiggyMcp.ts`, `server/swiggyMcpProxy.ts`, `functions/src/swiggyMcpProxy.ts`) supporting **`Auto` / `Live` / `Mock`** modes (default: `Auto`).

- **Endpoints:** `https://mcp.swiggy.com/food` and `https://mcp.swiggy.com/im` (Streamable HTTP, JSON-RPC 2.0, OAuth 2.1 + PKCE `S256`).
- **Strict read-only allow-list:**
  - Food: `get_addresses`, `search_restaurants`, `get_restaurant_menu`, `search_menu`, `get_food_cart`, `track_food_order`
  - Instamart: `get_addresses`, `search_products`, `your_go_to_items`, `get_cart`, `get_orders`, `get_order_details`
- **Mutations blocked:** Cart updates, coupon application, address edits, checkout, and order placement are rejected with HTTP **`403`** (`TOOL_NOT_ALLOWED`).
- **Honest fallback:** Without a valid server-side token, the header badge clearly displays **`Mock Fallback`** using SNUC-safe campus data.

---

## Repository Structure

```text
├── docs/                           # Presentation deck PDF (redacted for public sharing)
├── functions/                      # Optional Firebase Cloud Functions v2 (Blaze)
│   └── src/
│       ├── index.ts                # Authoritative OTP, selection, ledger & admin callables
│       └── swiggyMcpProxy.ts       # Production read-only Swiggy MCP HTTP proxy
├── scripts/
│   ├── seedFirestore.mjs           # Idempotent Firestore campus & reward rules seeder
│   └── swiggyOAuthPkce.mjs         # OAuth 2.1 + PKCE (S256) token helper
├── server/
│   └── swiggyMcpProxy.ts           # Vite dev middleware read-only Swiggy MCP proxy
├── src/
│   ├── components/                 # bounty/, common/, layout/, wallet/ UI components
│   ├── config/                     # constants.ts, defaultCampus.ts, firebase.ts
│   ├── context/                    # Auth, Campus, SwiggyMcp, Toast providers
│   ├── pages/                      # Auth, CollectionChoice, CreateBounty, Customer,
│   │                               # Collector, Wallet, Admin, CompleteProfile
│   ├── scripts/seedDemoData.ts     # Pre-seeded SNU Chennai Local Demo Mode state
│   ├── services/                   # dataService.ts, demoStore.ts, swiggyMcp.ts
│   ├── types/                      # Domain TypeScript interfaces
│   └── utils/                      # rewardCalculator, anonymize, collectorStats,
│                                   # imageProof, tracker, formatters
├── tests/
│   ├── rewardAndWallet.test.mjs    # Unit tests (value/weight slabs, alias, 20% cap, FIFO)
│   ├── swiggyMcpProxy.test.mjs     # Proxy allow-list, SSE parsing & error mapping tests
│   └── rules/firestoreRules.test.mjs # 11 Firestore emulator security rules tests
├── firebase.json                   # Hosting (no-cache index.html), Rules & Functions config
├── firestore.indexes.json          # Firestore composite indexes
└── firestore.rules                 # Hardened Spark security rules incl. server-rule OTP
```

---

## Setup & Run Instructions

### 1. Local Demo Mode (Zero Setup)
```bash
npm install
npm run dev
```
When `.env.local` has blank `VITE_FIREBASE_*` keys, the app boots in **Local Demo Mode** with pre-seeded SNU Chennai orders, applicants, monthly cap progress, and expiring wallet lot.

### 2. Shared Firebase Project (Spark Plan)
1. Copy `.env.example` → `.env.local` and fill in `VITE_FIREBASE_*` (gitignored).
2. Copy `.firebaserc.example` → `.firebaserc` and replace `your-firebase-project-id`.
3. Enable **Authentication** (Email/Password + Google) and **Cloud Firestore**.
4. Deploy rules, indexes, and Hosting (using `firebase-tools@14` if on JDK 21):
   ```bash
   npm run build
   npx -y firebase-tools@14 deploy --only firestore,hosting
   ```
5. Seed `campuses/snuc`, `campuses/snu-noida`, and `config/rewardRules` (idempotent, never overwrites existing docs):
   ```powershell
   $env:GOOGLE_APPLICATION_CREDENTIALS="path\to\service-account.json"
   node scripts/seedFirestore.mjs
   ```
6. To grant Admin access, set `role: "admin"` on the admin user's `users/{uid}` document in the Firebase Console (never store passwords in code or docs).

### 3. Optional Cloud Functions v2 (Blaze Plan)
```bash
npm --prefix functions install
npm --prefix functions run build
npx -y firebase-tools@14 functions:secrets:set SWIGGY_MCP_ACCESS_TOKEN
npx -y firebase-tools@14 deploy --only functions
```
Then set `VITE_USE_CLOUD_FUNCTIONS=true` in `.env.local`.

### 4. Optional Live Swiggy MCP (OAuth 2.1 + PKCE `S256`)
1. Register an app in Swiggy Builders Club with redirect URI `http://127.0.0.1:8787/callback`.
2. Run the PKCE helper to store the server-only token in `.env.local` (never prefix with `VITE_` or commit tokens):
   ```powershell
   $env:SWIGGY_OAUTH_CLIENT_ID="<your-client-id>"
   node scripts/swiggyOAuthPkce.mjs --write-env
   ```
3. Restart `npm run dev` and open the **`MCP: Auto`** badge in the header to verify `Proxy ready (token set server-side)`.

> **Tip:** `firebase.json` serves `/` and `/index.html` with `Cache-Control: no-cache, no-store, must-revalidate` so browsers always load the latest deployed bundle after updates.

---

## Testing & Verification

```bash
npm run typecheck                 # TypeScript strict check
npm run build                     # Production Vite bundle
npm test                          # Unit tests (rewards, anonymizer, wallet, MCP proxy)
npm --prefix functions run build  # Build Cloud Functions v2 TypeScript
npm run test:rules                # Firestore Emulator security rules suite (requires JDK 21)
```

---

## Security & Demo Credentials

- **Never commit** `.env.local`, `.firebaserc`, `.mcp.json`, service-account JSON keys, API tokens, or plaintext passwords.
- The published presentation deck (`docs/Bounty-Hunt-Swiggy-Food-for-Thought-2.0.pdf`) has been redacted to remove embedded admin credentials. **Admin demo credentials are shared privately with reviewers.**
