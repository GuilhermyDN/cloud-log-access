# Cloud Log Access Service

A backend-for-frontend (BFF) plus a React frontend that give controlled, authenticated
access to log files stored in cloud object storage. The backend talks to an
S3-compatible store (real AWS S3 or a local MinIO), and exposes REST endpoints to
list logs, download them, and mint short-lived pre-signed download links. The
frontend adds login, route guards with role-based authorization, and a logs view.

The whole thing runs locally with a single `docker compose up` - no cloud account
required, because MinIO stands in for S3 and is seeded with sample log files.

---

## Contents

- [Architecture](#architecture)
- [Quick start (Docker)](#quick-start-docker)
- [Running locally without Docker](#running-locally-without-docker)
- [Demo accounts & roles](#demo-accounts--roles)
- [User journey](#user-journey)
- [API reference](#api-reference)
- [Design decisions](#design-decisions)
- [Project layout](#project-layout)
- [Bonus: Terraform & CI](#bonus-terraform--ci)

---

## Architecture

```
                 ┌──────────────┐        ┌───────────────────┐        ┌──────────────┐
  Browser  ───▶  │   Frontend   │  REST  │      Backend      │  SDK   │    MinIO     │
  (React)        │  (nginx/SPA) │ ─────▶ │  (Express BFF)    │ ─────▶ │ (S3 storage) │
                 └──────────────┘  JWT   │  auth + storage   │        └──────────────┘
                                          └───────────────────┘
                                                   │
                        pre-signed URL (browser ──▶ MinIO directly, time-limited)
```

- **Frontend** never touches storage directly. It calls the backend with a JWT.
- **Backend** authenticates the request, authorizes by role, and is the only
  component holding storage credentials.
- **Storage** is abstracted behind a `StorageProvider` interface. Today there is an
  S3 provider (AWS/MinIO); GCS or Azure Blob would be another implementation of the
  same interface, with no route changes.

---

## Quick start (Docker)

Requirements: Docker + Docker Compose.

```bash
docker compose up --build
```

This starts four things:

| Service      | URL                        | Notes                                  |
| ------------ | -------------------------- | -------------------------------------- |
| Frontend     | http://localhost:5173      | The web app                            |
| Backend API  | http://localhost:4000      | REST API                               |
| MinIO API    | http://localhost:9000      | S3-compatible storage                  |
| MinIO console| http://localhost:9001      | Web UI (minioadmin / minioadmin)       |

A one-shot `minio-init` job creates the `app-logs` bucket and uploads the sample
logs from [`infra/seed-logs`](infra/seed-logs) on startup.

Open http://localhost:5173 and sign in with one of the [demo accounts](#demo-accounts--roles).

---

## Running locally without Docker

Useful for development. You still need MinIO for storage - the simplest way is to
start just that one container:

```bash
docker compose up -d minio minio-init
```

**Backend**

```bash
cd backend
cp .env.example .env
npm install
npm run dev        # http://localhost:4000
```

**Frontend**

```bash
cd frontend
cp .env.example .env
npm install
npm run dev        # http://localhost:5173
```

Backend tests:

```bash
cd backend && npm test
```

---

## Demo accounts & roles

Users are seeded in memory; passwords are bcrypt-hashed at startup.

| Username | Password   | Role     | Can list & download | Can create pre-signed links |
| -------- | ---------- | -------- | :-----------------: | :-------------------------: |
| `admin`  | `admin123` | `admin`  |         ✅          |             ✅              |
| `viewer` | `viewer123`| `viewer` |         ✅          |             ❌              |

Authorization is enforced on the backend (a viewer calling the presign endpoint
gets `403`), and the frontend hides admin-only actions accordingly.

---

## User journey

**1. Login** - unauthenticated users are redirected here by the route guard.

![Login page](docs/screenshots/login.png)

**2. Logs page** - lists the files in the bucket with size and last-modified, and a
download action. Downloads stream through the backend so the JWT is enforced.

![Logs page (admin)](docs/screenshots/logs-admin.png)

**3. Temporary link (admin only)** - request a short-lived pre-signed URL that
downloads the file straight from storage, bypassing the backend.

![Temporary access link](docs/screenshots/presign.png)

**4. Role in action** - a `viewer` sees the same list but no "Temporary link"
action, and the backend rejects the call even if it were attempted.

![Logs page (viewer)](docs/screenshots/logs-viewer.png)

---

## API reference

Base URL: `http://localhost:4000`. All `/api/logs/*` routes require
`Authorization: Bearer <token>`.

### `POST /api/auth/login`

```bash
curl -s http://localhost:4000/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"username":"admin","password":"admin123"}'
```

```json
{
  "token": "eyJhbGciOiJIUzI1NiIs...",
  "user": { "id": "1", "username": "admin", "role": "admin" }
}
```

### `GET /api/logs` - list log files

```bash
TOKEN=... # from the login response
curl -s "http://localhost:4000/api/logs?provider=aws&bucket=app-logs" \
  -H "Authorization: Bearer $TOKEN"
```

```json
{
  "provider": "aws",
  "bucket": "app-logs",
  "files": [
    { "key": "api-service.log", "size": 742, "lastModified": "2026-06-30T18:20:11.000Z" },
    { "key": "archive/2026-06-29-worker.log", "size": 388, "lastModified": "2026-06-30T18:20:11.000Z" }
  ]
}
```

### `GET /api/logs/download` - download a file

Streams the object with `Content-Disposition: attachment`.

```bash
curl -s "http://localhost:4000/api/logs/download?provider=aws&key=api-service.log" \
  -H "Authorization: Bearer $TOKEN" -O -J
```

### `POST /api/logs/presign` - temporary link (admin only)

```bash
curl -s http://localhost:4000/api/logs/presign \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"provider":"aws","key":"api-service.log","expiresInSeconds":300}'
```

```json
{
  "url": "http://localhost:9000/app-logs/api-service.log?X-Amz-Algorithm=...",
  "expiresInSeconds": 300,
  "expiresAt": "2026-06-30T18:35:00.000Z"
}
```

A `viewer` token on this endpoint returns `403 { "error": "Insufficient permissions for this action" }`.

### Errors

| Status | When                                             |
| ------ | ------------------------------------------------ |
| 400    | Missing/invalid body or query parameters         |
| 401    | Missing, malformed, or expired token             |
| 403    | Authenticated but role not allowed               |
| 404    | Unknown provider, or object/bucket not found     |

---

## Design decisions

- **BFF owns the credentials.** The browser never sees storage keys. It either
  streams downloads through the backend (auth enforced per request) or receives a
  pre-signed URL that is scoped to one object and expires quickly.

- **Provider abstraction.** `StorageProvider` (list / download / presign) keeps the
  routes independent of the cloud vendor. The S3 provider works unchanged against
  AWS S3 and MinIO/LocalStack by switching the endpoint and path-style flag - which
  is exactly how "supporting more providers is a bonus" would be added.

- **Two S3 clients for pre-signing.** Inside Docker the backend reaches MinIO at
  `http://minio:9000`, but that hostname means nothing to the browser. So the
  provider signs URLs with a second client bound to a browser-reachable
  `S3_PUBLIC_ENDPOINT` (`http://localhost:9000`), while all server-side calls use
  the internal endpoint. This is the one non-obvious bit of the storage layer.

- **Stateless JWT auth.** Simple and appropriate for a BFF. The login endpoint
  returns the same response for unknown users and wrong passwords, so it doesn't
  leak which usernames exist. Passwords are bcrypt-hashed even for the seed users.
  In production the app refuses to start without a real `JWT_SECRET`, so it can
  never silently fall back to a shared default.

- **Authorization in one place.** `authenticate` + `requireRole()` middleware guard
  the routes; the frontend mirrors the rules for UX only and treats the server as
  the source of truth. A request may name a bucket, but the backend only serves
  buckets on a configured allow-list (`ALLOWED_BUCKETS`), so a caller can't
  repurpose the service's credentials to read an arbitrary bucket.

- **Centralized, persisted session on the frontend.** A single Zustand store holds
  `{ token, user }` and persists to `localStorage`, so a reload restores the
  session. The axios client reads the token from that store and, on any `401`,
  clears it so the guards send the user back to login.

- **Input validation.** Request bodies and query params are validated with `zod`,
  and pre-signed URL lifetimes are clamped (30s-1h) so a client can't request an
  absurd expiry.

---

## Project layout

```
.
├── backend/                 # Express BFF (TypeScript)
│   ├── src/
│   │   ├── auth/            # users, JWT, auth/role middleware
│   │   ├── storage/        # StorageProvider interface + S3 provider
│   │   ├── routes/         # auth and logs routes
│   │   └── middleware/     # error handler
│   └── tests/              # vitest + supertest
├── frontend/                # React + Vite + TypeScript
│   └── src/
│       ├── api/            # axios client + API calls (the "middleware" layer)
│       ├── store/          # Zustand auth store (global, persisted)
│       ├── components/     # route guard, layout, presign dialog
│       └── pages/          # Login, Logs
├── infra/
│   ├── seed-logs/          # sample logs uploaded to the bucket on startup
│   └── terraform/          # bonus: provision a real S3 bucket
├── .github/workflows/ci.yml # bonus: lint/build/test on push & PR
└── docker-compose.yml
```

---

## Bonus: Terraform & CI

- **Terraform** ([`infra/terraform`](infra/terraform)) provisions a private,
  versioned S3 bucket with all public access blocked. See its
  [README](infra/terraform/README.md).

- **CI** ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) runs on every push
  and PR: it lints, type-checks/builds, and runs the backend tests, and lints and
  builds the frontend.
