# Swiggy Bounty Hunt — Shiv Nadar University Chennai

Peer-to-peer campus food pickup and handover platform built with **React + TypeScript + Vite + Tailwind CSS + Firebase (Auth, Firestore, Cloud Functions v2)** and a modular read-only **Swiggy MCP** adapter.

- **Live Prototype:** https://swiggy-bounty-snuc.web.app
- **Demo Video (8 min):** [Watch on Google Drive](https://drive.google.com/file/d/1NAmOOLXL82OL6AQqHp-cXyXMwzwx28N2/view?usp=drive_link)
- **Presentation Deck:** [docs/Bounty-Hunt-Swiggy-Food-for-Thought-2.0.pdf](docs/Bounty-Hunt-Swiggy-Food-for-Thought-2.0.pdf)

## Quick Start (Local Demo Mode)

```bash
npm install
npm run dev
```

When `.env.local` has blank `VITE_FIREBASE_*` keys, the app runs in **Local Demo Mode** with pre-seeded SNU Chennai data (`SWG12345`, `Hostel Block B`, applicants, `6 / 10` monthly cap, `Expiring in 5 days` wallet lot).

## 1. Connect Shared Firebase Project (All 4 Laptops)
1. Fill `VITE_FIREBASE_*` in `.env.local` (already gitignored).
2. Copy `.firebaserc.example` to `.firebaserc` and replace `your-firebase-project-id`.
3. Enable **Authentication** (Email/Password + Google) and **Cloud Firestore**.
4. Deploy rules & indexes:
   ```bash
   npx -y firebase-tools@latest deploy --only firestore
   ```
5. Seed `campuses/snuc`, `campuses/snu-noida`, and `config/rewardRules`:
   ```bash
   set GOOGLE_APPLICATION_CREDENTIALS=path\to\service-account.json
   node scripts/seedFirestore.mjs
   ```

## 2. Deploy Authoritative Cloud Functions v2 (`functions/`, Blaze Plan)
Server-side functions enforce atomic collector selection, Pickup OTP verification, reward slab recalculation, monthly reward caps, idempotent cashback credits, FIFO 30-day wallet redemptions, admin actions, and the production `/api/swiggy-mcp/**` proxy.

```bash
npm --prefix functions install
npm --prefix functions run build
npx -y firebase-tools@latest functions:secrets:set SWIGGY_MCP_ACCESS_TOKEN
npx -y firebase-tools@latest deploy --only functions
```
Then set `VITE_USE_CLOUD_FUNCTIONS=true` in `.env.local`.

## 3. Connect Live Swiggy MCP (OAuth 2.1 + PKCE `S256`)
1. Register an app in Swiggy Builders Club with redirect URI `http://127.0.0.1:8787/callback`.
2. Run the PKCE helper to store the server-only token in `.env.local` (never commit tokens):
   ```powershell
   $env:SWIGGY_OAUTH_CLIENT_ID="<your-client-id>"
   node scripts/swiggyOAuthPkce.mjs --write-env
   ```
3. Restart `npm run dev` and open the **`MCP: Auto`** badge in the header to verify `Proxy ready (token set server-side)`.

> **Security:** Only read-only Swiggy MCP tools are allow-listed (`server/swiggyMcpProxy.ts` & `functions/src/swiggyMcpProxy.ts`). Cart mutations, payments, and order placement are blocked with HTTP `403`.
