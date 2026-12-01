# Five Eras of Money — a concept for First Abu Dhabi Bank

An interactive journey through five eras of money in the UAE. Six personal choices build a money profile, reveal a money persona, paint the visitor's future goal in the artistic style of their era, and suggest FAB products that may suit them.

> **Status: concept prototype, pending FAB review.** It is not approved by First Abu Dhabi Bank. See [Before launch](#before-launch).

This branch (`fab-five-eras-of-money`) adapts the *Art Through You* project on `main`. The engine is the same: chapters, then a profile, then a match, then a personalised result.

## The journey

1. **Five chapters, one per era of money**, each with six choices:
   - **The Age of Trade** (c. 2500 BCE): copper trade from ancient Magan.
   - **The Pearling Era** (late 19th to early 20th century): advances, debt and the diving season.
   - **A Crossroads of Currencies** (mid-20th century): thalers, rupees and the Gulf rupee.
   - **The Dirham** (1973 onwards): a currency for a new nation.
   - **Digital Money** (today): cards, apps, Jaywan and the Digital Dirham.
2. **A final reflection** set today: "What would you most like your money to make possible?" There are six goals: a home, travel, children's education, financial freedom, a business, or giving back.
3. **Results:**
   - The visitor's money persona, money profile, matched era and strongest quality.
   - Their goal, painted in their era's style, with an explanation of how each choice shaped it.
   - Three indicative FAB products for their persona, with FAB's own disclaimer.
   - Their five journey moments.
   - Download, share and start-again actions.

## How matching works

- **Points:** every answer, all six, adds 0–3 points to five qualities: **Security, Growth, Lifestyle, Planning and Family & community**.
- **Scores (0–100):** a score is the share of all possible journeys that score lower on that quality.
- **Persona:** the visitor gets the persona whose pattern their profile matches most closely. The personas are The Trader, The Steady Saver, The Explorer, The Guardian and The Future Maker.
- **Balance:** across all 46,656 possible journeys, each persona wins 16–23% of the time.
- **Code:** the points and patterns are in `src/lib/quiz.ts`, and the product matches are in `src/lib/fab-products.ts`.

## Privacy by design

- No financial details are asked (no salary, balances or account numbers). The only personal input is a first name and an optional face photo.
- Progress stays in the visitor's browser (`localStorage`) by default. Nothing is displayed publicly unless the visitor explicitly ticks the **Exhibit approval** checkbox on their results page (and unticking removes it at any time).
- Image prompts sent to the image service contain only the choices, never the visitor's name.
- Optional visitor photos (captured via camera or uploaded) are held in memory only for generating the final portrait via `/api/portrait-photo` and are never stored in a database. Before public FAB launch, confirm data-protection approval for third-party image processing.

## Public Exhibit (`/exhibit`)

- Visitors can tick the approval checkbox beneath their generated artwork on the results page to showcase their painted future **and all five era chapter artworks** directly on `/exhibit`, alongside their first name, money persona, matched era, and story.
- Unticking the checkbox — or clicking **Remove my artworks from Exhibit** directly on their showcase — immediately removes their collection using a private per-session token.
- Persistence uses Supabase (`supabase/migrations/002_exhibit.sql`) when `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are configured, and falls back to a local JSON file (`.data/exhibit.json`) for zero-config local development.

## Run locally

Requirements: Node.js 20+ and npm.

```bash
npm install
cp .env.example .env.local   # add CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN
npm run dev
```

Open http://localhost:3000. Without Cloudflare keys, the journey still works and shows clearly labelled era-styled preview pictures (including a styled preview integrating the visitor's photo when provided). Add `?demo` to the URL to skip image generation entirely (useful for presentations).

Images come from Cloudflare Workers AI: FLUX.1 schnell paints the five chapter artworks and text-only final portraits, and FLUX.2 Klein (`/api/portrait-photo`) integrates the visitor's face photo into the final future portrait. Gemini is not used on this branch.

## Before launch

This prototype is built to be ready for FAB's review, not to bypass it. Before any customer sees it:

- **Compliance and legal:** approve the product matching logic, every product summary, eligibility note and the disclaimer wording. Confirm whether persona-based suggestions are acceptable under CBUAE consumer-protection rules. Loans and Elite products are deliberately excluded from matching (`src/lib/fab-products.ts`).
- **Product data:** FAB to confirm product names and descriptions (read from bankfab.com in November 2026), and supply direct product-page URLs (category pages are used for now). Rates and fees are deliberately not shown.
- **History:** fact-check every historical note in `src/lib/eras.ts`, ideally with a historian, and replace the Wikipedia sources with authoritative ones.
- **Brand:** replace the placeholder colour tokens in `src/app/globals.css` and the text "FAB" mark with FAB's official brand assets.
- **Arabic:** add a full Arabic version with right-to-left layout.
- **AI imagery:** approve the use of AI-generated images for customers, and the image provider's data handling. Review image prompts for cultural sensitivity.
- **Hosting and security:** deploy on FAB-approved infrastructure, configure Supabase (`002_exhibit.sql`) for persistent Exhibit storage, and add rate limiting to `/api/artwork` and `/api/exhibit`.
- **Accessibility:** run an audit against FAB's accessibility statement.

## Project structure

```text
src/app/page.tsx                The journey, results UI and Exhibit approval tickbox
src/app/exhibit/page.tsx        The public Exhibit gallery page (/exhibit)
src/app/exhibit/ExhibitGallery.tsx  Direct multi-artwork visitor showcases and era filters
src/app/api/artwork/            Cloudflare FLUX image endpoint
src/app/api/exhibit/            Exhibit API (list, approve/publish, remove)
src/lib/exhibit-store.ts        Exhibit persistence (Supabase + local JSON fallback)
src/lib/fallback-art.ts         Era-styled preview SVG generators for portrait & chapters
src/lib/image-utils.ts          Client-side image preparation for Exhibit uploads
src/lib/eras.ts                 The five eras of money: scenes, questions, choices, historical notes
src/lib/quiz.ts                 Money profile, personas, goals, matching and image prompts
src/lib/fab-products.ts         Indicative FAB product matches and disclaimer
src/lib/cloudflare-ai.ts        Cloudflare Workers AI helper
src/lib/types.ts                Saved session and Exhibit types
supabase/migrations/002_exhibit.sql  Supabase table schema for approved Exhibit artworks
```
