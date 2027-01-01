# frontendC — Ndërfaqja Web Next.js 15 (CT 128 — 192.168.200.40:3000)

Aplikacioni kryesor **Next.js 15 (App Router + TypeScript) + Tailwind CSS v4** në gjuhën shqipe, me `output: 'standalone'` për Docker.

## Konfigurimi & Ngritja

```bash
cp .env.example .env
# Konfiguroni NEXT_PUBLIC_API_BASE_URL dhe NEXT_PUBLIC_STORAGE_URL (gjithashtu build args)
docker compose up -d --build
```

## Arkitektura e Klientit

- **Autentikimi & Auto-Refresh** ([api-client.ts](src/lib/api-client.ts)):
  - Të gjitha kërkesat përdorin `credentials: 'include'` për cookie-t `HttpOnly` (`access_token`, `refresh_token`).
  - Në `401`, ekzekutohet automatikisht një herë `POST /api/v1/auth/refresh` me **promise lock** (parandalon thirrje të dyfishta kur disa requests dështojnë njëkohësisht) dhe përsëritet kërkesa origjinale; në dështim, ridrejton te `/login?next=...`.
- **`AuthProvider` / `useAuth()`** ([auth-provider.tsx](src/components/auth-provider.tsx)): ngarkon `/api/v1/auth/me`, ekspozon `user`, `school_role`, `active_clubs`, `unreadCount` dhe `logout()`.
- **Upload 2-fazor në MinIO** ([upload.ts](src/lib/upload.ts)): `POST /uploads/initiate` → `XMLHttpRequest PUT` direkt në `storage.klubet.harryfultz.local` (`withCredentials: false`, **me progress bar**) → `POST /uploads/:fileId/complete`.
- **Middleware** ([middleware.ts](src/middleware.ts)): mbron rrugët `/dashboard`, `/clubs`, `/projects`, `/materials`, `/notifications`, `/admin` në nivel Edge.

## Faqet e Implementuara

- `/login` — Hyrja me Active Directory dhe mesazhe të qarta gabimi.
- `/dashboard` — Përmbledhje sipas rolit (`Nxenes`, `Mesues`, `Drejtoria` / `Admin`).
- `/clubs` — Katalogu me filtra (viti shkollor, kategoria, kërkimi), krijimi i klubit, dhe "Regjistrohu / Dërgo kërkesë".
- `/clubs/[clubId]` — 3 Tabs: **Materialet** (module, dukshmëri, upload 2-fazor, shkarkim), **Projektet** (krijim individual/grup), **Anëtarët & Kërkesat** (miratim/refuzim, shtim/heqje manuale, promovim `Koordinator_Klubi` me overrides, arkivim klubi).
- `/projects` & `/projects/[projectId]` — Menaxhimi i ekipit, linqe të jashtme, versione `v1, v2, ...`, upload 2-fazor, historia e versioneve MinIO dhe paneli i vlerësimit nga mësuesi.
- `/materials` — Qasje e shpejtë te materialet e çdo klubi.
- `/notifications` — Filtrim të palexuara, `read` / `read-all`, dhe numërues në sidebar/navbar.
- `/admin` — `Admin` (R/W) & `Drejtoria` (lexim): vitet shkollore, `system_settings`, `ad-mappings`, `backups`, dhe `audit-logs`.
