# Integration Plan: mediflow-backend ↔ mediflow

## Architecture

Angular (`npm run dev` / `start:proxy`) → `/api/*` proxy → Spring Boot `:8080` → PostgreSQL.

Backend follows `doc/coding-patterns-and-style.md`: Controller → Service → Validator / Mapper / Command / QueryService (+ Predicate).

## Run locally

```bash
cd mediflow-backend
docker compose up -d db
# JAVA_HOME → JDK 25
mvn spring-boot:run

cd ../mediflow
npm run dev   # :3000 with proxy to :8080
```

Demo users (default): `admin@mediflow.io` / `mediflow2026` (and role-specific presets on the login screen).

## Auth (unchanged URLs)

| Step | Endpoint |
|------|----------|
| CSRF | `GET /api/auth/csrf` |
| Login | `POST /api/auth/login` → `{ username, roles, permissions, token }` |
| Me | `GET /api/me` |

## Domain API map (style guide paths)

Envelope: `{ success, data, message? }` via `ApiResponseEntityFactory`.

| Feature | Base path | Mutations | Reads |
|---------|-----------|-----------|-------|
| Batch | `/api/inventory/batch` | `POST /`, `PUT /`, `DELETE ?id=` | `POST /search-list\|page\|term` |
| Sale | `/api/pos/sale` | `POST /` | `POST /search-*` |
| Prescription | `/api/prescription/prescription` | `POST /`, `/review`, `/dispense` | `POST /search-*` |
| Purchase order | `/api/purchase/order` | `POST /`, `/receive` | `POST /search-*` |
| Transfer | `/api/transfer/stock` | `POST /`, `/receive` | `POST /search-*` |
| Return | `/api/returns/return` | `POST /`, `/status` | `POST /search-*` |
| Ops audit | `/api/opsaudit/log` | — | `POST /search-list\|page` |
| Copilot | `/api/copilot/chat` | `POST /` `{ message }` | — |
| Order (sample) | `/api/order` | style CRUD/search | — |
| Admin RBAC | `/api/admin/roles`, `/permissions` | raw arrays (not envelope) | |

Permissions remain `resource:action` (e.g. `batch:read`, `sale:create`).

## Backend packages

`common`, `inventory`, `pos`, `prescription`, `purchase`, `transfer`, `returns`, `opsaudit`, `copilot`, `order`, plus `auth` / `access` / `user` / `audit` / `session` / `config`.
