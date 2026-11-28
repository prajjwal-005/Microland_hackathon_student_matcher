# SquadUp — Student Team Matcher

A React + TypeScript + Capacitor 8 mobile & web app backed by a Node.js / Express + Prisma API.

```
├── src/        React 19 + TypeScript mobile-first UI (Explore, Team Finder, QR Join, Profile)
├── android/    Capacitor 8 native Android project (biometric lock, QR scanner, push guard)
└── backend/    Express + Prisma ORM API (SQLite locally, Groq tool-calling agent, 508-user seed)
```

## Run locally

**1. Backend**
```bash
cd backend
npm install
cp .env.example .env        # optional: add GROQ_API_KEY
npx prisma generate
npx prisma db push
node prisma/seed.js         # seeds 508 builders + 10 projects (demo@squadup.dev / demo1234)
npm start                   # http://localhost:5000
```

**2. Web**
```bash
npm install
cp .env.example .env        # set VITE_API_URL (http://localhost:5000 for web, LAN IP for phone)
npm run dev                 # http://localhost:5173
```

**3. Android**
```bash
npm run build
npx cap sync android
npx cap open android
```
Or run `./gradlew assembleDebug` inside `android/`.

## Deploy to Cloud (Anyone on Any Network)

**Option A — Render (1-Click Blueprint for Backend + Web via [render.yaml](render.yaml)):**
1. Push your branch (or merge to `develop`), open [Render](https://dashboard.render.com) -> **New +** -> **Blueprint**, and connect this repository.
2. When prompted for `GROQ_API_KEY`, paste your Groq key (leave blank to use the rule-based matcher fallback).
3. Wait ~2 minutes: Render deploys **`squadup-api`** (auto-runs `prisma db push` and seeds 508 builders + 10 squads on first boot) and **`squadup-web`** (auto-linked to the API).
4. **Point the Android APK to the live server:** put your live `https://squadup-api....onrender.com` URL in root `.env` (`VITE_API_URL=...`), run `npm run build && npx cap sync android`, and rebuild `app-debug.apk`.

**Option B — Docker / Google Cloud Run / Railway (Backend):**
Deploy the `backend/` folder (`backend/Dockerfile`), set `JWT_SECRET_KEY`, `DATABASE_URL="file:./dev.db"`, and optionally `GROQ_API_KEY`.
