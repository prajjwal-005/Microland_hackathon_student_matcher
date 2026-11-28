# SquadUp — Student Team Matcher

A hybrid mobile and web app that helps students find teammates for hackathons.
Built with React + TypeScript + Capacitor 8, backed by a Node.js / Express +
Prisma API.

**Live backend:** <https://microland-hackathon-student-matcher.onrender.com>
(health check: [`/api/health`](https://microland-hackathon-student-matcher.onrender.com/api/health))

## What it does

- **Profiles:** sign up with your skills and availability, and edit them later.
- **Explore:** browse hackathon projects, search them, filter by skill, or start
  your own.
- **Project pages:** team members, suggested matches, and a QR code / join code
  to invite people.
- **Join:** scan a project's QR code on the phone (or type the code on the web).
- **Find (AI helper):** type a goal like *"Build my team for a fintech hack
  (need React + backend + pitch)"*. It finds matching students, explains why
  each fits, suggests who does what, drafts intro messages and lists next
  steps. **Nothing is sent until you approve.**
- **Native features:** biometric login (fingerprint, or PIN as a fallback),
  light/dark theme, offline cache, QR scanning and push notifications.

## How it fits together

```
Android app (Capacitor)  ─┐
                          ├──►  Express API (Render)  ──►  Prisma  ──►  Database
Web app (browser)        ─┘          │
                                     ├──►  Groq (AI helper)
                                     └──►  Firebase Cloud Messaging (push)
```

```
├── web/        React 19 + TypeScript UI (Explore, Find, Join, Profile); build output in web/dist
├── android/    Capacitor 8 Android project
├── backend/    Express + Prisma API, AI agent, 508-user seed
└── docs/       Project notes (docs/CHANGES.md)
```

## Which backend the app uses

The app picks the backend automatically:

| Command | Backend | Set in |
|---|---|---|
| `npm run dev` | Your local backend, `http://localhost:5000` | `web/.env.development` |
| `npm run build` (and the Android app built from it) | The Render backend | `web/.env.production` |

To point at a different backend on your machine only, create
`web/.env.development.local` or `web/.env.production.local` (ignored by git) with
`VITE_API_URL=...`.

## Run locally

### 1. Backend

```bash
cd backend
npm install
cp .env.example .env        # set JWT_SECRET_KEY; GROQ_API_KEY is optional
npx prisma generate
npx prisma db push
npm run seed                # 508 students + 10 projects; demo login: demo@squadup.dev / demo1234
npm start                   # http://localhost:5000
```

### 2. Web

```bash
npm install
npm run dev                 # http://localhost:5173, uses the local backend
```

### 3. Android

The installed app uses the **Render** backend.

```bash
npm run build
npx cap sync android
npx cap open android        # then press Run in Android Studio
```

To build from the terminal instead, set the SDK path and Java 21 (Android
Studio's bundled Java works; newer versions such as Java 25 fail):

```bash
export ANDROID_HOME="$HOME/Android/Sdk"
export JAVA_HOME="<path to Java 21>"   # e.g. $HOME/.jdks/jbr-21.x
npx cap run android
```

**Testing the phone against your local backend:** build with
`web/.env.production.local` set to `VITE_API_URL=http://localhost:5000`, plug the
phone in by USB, and run:

```bash
adb reverse tcp:5000 tcp:5000
```

## Backend settings

Set these in `backend/.env` locally, and as environment variables on Render.
Never commit real values.

| Variable | Required | What it's for |
|---|---|---|
| `DATABASE_URL` | Yes | Database connection. Locally `file:./dev.db` (SQLite) |
| `JWT_SECRET_KEY` | Yes | Signs login tokens. Use a long random value, e.g. `openssl rand -hex 32` |
| `PORT` | No | Defaults to 5000. Render sets it automatically |
| `GROQ_API_KEY` | No | Turns on the AI helper's smart mode. Without it, the helper uses simple skill matching |
| `GROQ_MODEL` | No | Groq model, default `openai/gpt-oss-120b` |
| `FIREBASE_SERVICE_ACCOUNT` | No | Firebase service-account JSON (one line, or base64). Turns on push notifications |

## Deploying the backend on Render

The backend runs as a Render **Web Service** built from this repo. Recommended settings:

| Setting | Value |
|---|---|
| Root directory | `backend` |
| Runtime | Node |
| Build command | `npm install && npx prisma generate && npx prisma db push` |
| Start command | `npm start` |
| Environment | The variables in the table above |

After the first deploy, seed the database once by running `npm run seed` with
the hosted `DATABASE_URL`.

Notes on the free tier:
- **It sleeps after 15 minutes idle,** and the first request afterwards takes
  about a minute. Open `/api/health` a few minutes before a demo to wake it.
- **Its disk isn't permanent.** With SQLite, data is reset whenever the server
  sleeps or redeploys. Use a hosted Postgres database (e.g. Neon, free) for
  data that lasts: set `provider = "postgresql"` in
  `backend/prisma/schema.prisma` and point `DATABASE_URL` at it.

## Push notifications

Push uses Firebase Cloud Messaging. Notifications are sent when someone invites
you to a team, joins your project, asks to join it, or answers your join
request.

1. Create a Firebase project and add an Android app with package name
   `com.teamx.com`.
2. Put the downloaded `google-services.json` in `android/app/`.
3. In Project settings → Service accounts, generate a private key and set its
   content as `FIREBASE_SERVICE_ACCOUNT` on the backend. **Keep this key
   secret.**
4. Rebuild the app (`npm run build && npx cap sync android`) and reinstall it.

Without these, the app and backend work normally and simply don't send
notifications.

## Troubleshooting

| Problem | Fix |
|---|---|
| "Failed to fetch" on the phone | The phone can't reach the backend. Check `/api/health` on Render (it may be waking up), or use `adb reverse` for a local backend |
| `ERR_SDK_NOT_FOUND` from `npx cap run android` | Set `ANDROID_HOME` |
| Gradle: `Unsupported class file major version 69` | Gradle is running on Java 25. Use Java 21 |
| "Found another Vite dev process" | An old `npm run dev` is still running. Stop it first |

## Team

- [Anxhul10](https://github.com/Anxhul10)
- [RishiTalluri](https://github.com/RishiTalluri)

See [docs/CHANGES.md](docs/CHANGES.md) for who built what.
