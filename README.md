# nestjs-postgres-ai

NestJS 11 + PostgreSQL backend and a Vue 3 + TypeScript frontend, ported from the
FastAPI application in `../fastapi-postgres-ai`. It provides the same management
UI and API surface: users, roles, devices, live device events over WebSocket,
BR.de traffic news, and AI features (summary, web search, data-file analysis,
and YOLOv8 traffic counting).

## Tech Stack

### Backend

- [NestJS 11](https://nestjs.com/) — application framework
- [TypeORM](https://typeorm.io/) + [PostgreSQL](https://www.postgresql.org/)
- [@nestjs/jwt](https://docs.nestjs.com/security/authentication) + Passport — JWT auth with bcrypt passwords
- [@nestjs/swagger](https://docs.nestjs.com/openapi/introduction) — OpenAPI at `/docs`
- [ws](https://github.com/websockets/ws) — device event WebSocket (`/events/ws`)
- [xlsx](https://www.npmjs.com/package/xlsx), [papaparse](https://www.npmjs.com/package/papaparse), [cheerio](https://www.npmjs.com/package/cheerio), [fast-xml-parser](https://www.npmjs.com/package/fast-xml-parser), [marked](https://www.npmjs.com/package/marked) — data-file parsing and report rendering
- [nest-winston](https://github.com/golevelup/nestjs-winston) — rotating logs
- [@nestjs/cache-manager](https://docs.nestjs.com/techniques/caching) — in-memory caching

### Frontend (`frontend/`)

- [Vue 3](https://vuejs.org/) + [TypeScript](https://www.typescriptlang.org/) — all components use `<script setup lang="ts">`
- [Vite](https://vite.dev/) + [vue-router](https://router.vuejs.org/) — dev server and SPA routing
- `vue-tsc` — strict type checking; `npm run build` type-checks before bundling
- [Bootstrap 5](https://getbootstrap.com/), [Chart.js](https://www.chartjs.org/) via `vue-chartjs`, [Leaflet](https://leafletjs.com/)
- [axios](https://axios-http.com/) with a Bearer-token interceptor

## Prerequisites

- Node.js 20+
- PostgreSQL running locally (or reachable via env vars)
- Optional, for traffic analysis: Python with `ultralytics`, `opencv-python` and `requests`, plus a YOLOv8 model (`yolov8n.pt`)

## Project setup

```bash
# backend
npm install

# frontend
cd frontend
npm install
```

## Environment configuration

Create `.env` in the project root:

```env
DB_HOST=localhost
DB_PORT=5432
DB_USERNAME=postgres
DB_PASSWORD=123456
DB_NAME=dzservice
PORT=3000
JWT_SECRET=your-secret-key-here

# AI (OpenAI-compatible endpoint, e.g. NVIDIA integrate / OpenRouter)
LLM_API_KEY=...
LLM_BASE_URL=https://integrate.api.nvidia.com/v1
LLM_BASE_MODEL=minimaxai/minimax-m3.1-flash
TAVILY_API_KEY=...

# Optional YOLO sidecar
PYTHON_PATH=python
YOLO_MODEL_PATH=D:\path\to\yolov8n.pt
```

The server listens on port `3000` unless `PORT` is set. `JWT_SECRET` is required
for authentication. AI endpoints return a clear error until the three `LLM_*`
variables are configured; `/ai/search` also needs `TAVILY_API_KEY`.

### Database bootstrap

`synchronize` is disabled, but `DatabaseBootstrapService` creates the missing
tables on startup (`CREATE TABLE IF NOT EXISTS`) and seeds the default account
`admin` / `admin123`. Equivalent SQL:

```sql
CREATE TABLE "users" (
  "id" SERIAL PRIMARY KEY,
  "account" varchar(50) NOT NULL UNIQUE,
  "name" varchar(50),
  "email" varchar(50),
  "pwd" varchar(200) NOT NULL,
  "isactive" boolean DEFAULT true,
  "roleid" bigint,
  "createddate" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updateddate" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "devices" (
  "id" SERIAL PRIMARY KEY,
  "code" varchar(50) UNIQUE,
  "name" varchar(50),
  "devicetype" varchar(20),
  "params" varchar(200),
  "lat" numeric(9,6),
  "lng" numeric(9,6),
  "isactive" boolean DEFAULT true,
  "status" varchar(20),
  "createddate" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updateddate" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "roles" (
  "id" SERIAL PRIMARY KEY,
  "name" varchar(50),
  "createddate" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updateddate" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "roledevices" (
  "roleid" bigint NOT NULL REFERENCES "roles"("id"),
  "deviceid" bigint NOT NULL REFERENCES "devices"("id"),
  PRIMARY KEY ("roleid", "deviceid")
);
```

## Run

```bash
# backend (watch mode)
npm run start:dev

# backend (production)
npm run build && npm run start:prod

# frontend dev server (proxies API + WebSocket to :3000)
cd frontend && npm run dev

# frontend production build, served by Nest from frontend/dist
cd frontend && npm run build

# frontend type-check only (vue-tsc)
cd frontend && npm run typecheck
```

When `frontend/dist` exists, Nest serves the SPA and falls back to
`index.html` for client-side routes. `/docs` and all API prefixes are excluded
from the fallback.

## Web app

Pages (Vue Router): Login, Home (stats + Chart.js), News, Search Assistant,
Data Analysis, Users, Roles, Devices, Devices Map, Events. The SPA is written in
TypeScript (`frontend/tsconfig.json`, strict mode). `frontend/public/config.json`
can override `API_BASE_URL` and `APP_TITLE` at runtime.

Device events stream over `ws(s)://<host>/events/ws?token=<JWT>`; the client
sends `ping` every 30 seconds and receives `snapshot`, `event` and `pong`
messages. Only the newest event per `deviceid` is shown.

## API endpoints

### Authentication

| Method | Path                      | Description                                    | Auth |
| ------ | ------------------------- | ---------------------------------------------- | ---- |
| POST   | `/auth/token`             | Login `{account,password}` → `access_token`    | No   |
| POST   | `/auth/hashpwd`           | Hash a password (JSON `{password}`)            | No   |
| POST   | `/auth/hashpwd/:password` | Hash a password from the path                  | No   |

Use `Authorization: Bearer <access_token>`. All endpoints except those marked
public require a valid JWT. Swagger UI at `/docs` has a working Authorize button.

### App

| Method | Path               | Description        | Auth |
| ------ | ------------------ | ------------------ | ---- |
| GET    | `/`                | Greeting           | Yes  |
| GET    | `/api/hello?name=` | Personalized hello | Yes  |

### Users

| Method | Path         | Description           | Auth |
| ------ | ------------ | --------------------- | ---- |
| GET    | `/users`     | List users            | Yes  |
| GET    | `/users/:id` | Get one user          | Yes  |
| POST   | `/users`     | Create user           | Yes  |
| PUT    | `/users/:id` | Replace/update user   | Yes  |
| PATCH  | `/users/:id` | Update user           | Yes  |
| DELETE | `/users/:id` | Delete user           | Yes  |

Body (PascalCase, matching the FastAPI contract): `Account`, `Pwd`, `Name`,
`Email`, `IsActive`, `RoleId`. Lowercase aliases are accepted. Creation rejects
duplicate accounts with HTTP 409; an empty `Pwd` on update keeps the old one.

### Devices

| Method | Path           | Description                        | Auth |
| ------ | -------------- | ---------------------------------- | ---- |
| GET    | `/devices`     | List devices                       | Yes  |
| GET    | `/devices/:id` | Get one device                     | Yes  |
| POST   | `/devices`     | Create device (`Code` required)    | Yes  |
| PUT    | `/devices/:id` | Replace/update device              | Yes  |
| PATCH  | `/devices/:id` | Update device                      | Yes  |
| DELETE | `/devices/:id` | Delete device                      | Yes  |

`GET /devices?user_account=<account>` filters by the role's related devices —
the same behavior as the reference app. Fields: `Code`, `Name`, `DeviceType`,
`Params`, `Lat`, `Lng`, `IsActive`, `Status`, plus `Id`, `CreatedDate`,
`UpdatedDate`. `Params` is a JSON string; the UI reads `Params.VideoStream`.

### Roles

| Method | Path         | Description                             | Auth |
| ------ | ------------ | --------------------------------------- | ---- |
| GET    | `/roles`     | List roles including related devices    | Yes  |
| GET    | `/roles/:id` | Get one role                            | Yes  |
| POST   | `/roles`     | Create role `{Name, DeviceIds}`         | Yes  |
| PUT    | `/roles/:id` | Replace/update role                     | Yes  |
| PATCH  | `/roles/:id` | Update role                             | Yes  |
| DELETE | `/roles/:id` | Delete role (clears roledevices links)  | Yes  |

### Events

| Method | Path        | Description                                      | Auth |
| ------ | ----------- | ------------------------------------------------ | ---- |
| GET    | `/events`   | Snapshot: newest event per device                | Yes  |
| POST   | `/events`   | Publish an event `{deviceid,devicename,status,type,eventtime}` | Yes |
| WS     | `/events/ws?token=<JWT>` | Stream `{kind:'snapshot'\|'event'\|'pong'}` | JWT |

Publishing an event also updates the matching device's `Status` and
`UpdatedDate` by `Code == deviceid`.

### News

| Method | Path     | Description                                    | Auth |
| ------ | -------- | ---------------------------------------------- | ---- |
| GET    | `/news`  | BR.de Bayern traffic messages (2-minute cache) | No   |

`?force=1` bypasses the cache. Response: `{summary, timestamp, total, messages[]}`
with `id`, `category`, `category_id`, `headline`, `description`, `time`,
`visualization`, `lat`, `lon`, `both_directions`.

### AI

| Method | Path              | Description                                      | Auth |
| ------ | ----------------- | ------------------------------------------------ | ---- |
| POST   | `/ai/summary`     | Summarize device stats `{stats}`                 | Yes  |
| POST   | `/ai/search`      | Tavily search + LLM answer, HTML result `{query}` | No |
| POST   | `/ai/data`        | Analyze an uploaded tabular file → `{html}`      | Yes  |
| POST   | `/ai/data/deep`   | Deeper analysis report                           | Yes  |
| POST   | `/ai/traffic/cars`| YOLOv8 vehicle count `{url,conf?,vehicle_classes?}` | Yes |

`/ai/data` accepts multipart field `file` with CSV/TSV/XLS/XLSX/JSON/JSONL/XML/HTML.
Reports contain deterministic statistics, IQR outliers, an ECharts chart, and a
(narrative generated by the LLM when configured, otherwise deterministic).

`/ai/traffic/cars` spawns `ai/traffic_detect.py` with the URL, model path and
confidence. It returns `{vehicles, by_class, image_base64}`. The route responds
503 with setup hints when Python or `ultralytics` is unavailable.

## Notes on parity with the FastAPI app

- JSON uses PascalCase field names (`Id`, `Account`, `Name`, `Pwd`, ...), so the
  same clients work against both backends.
- All POST/PUT/PATCH/DELETE endpoints return HTTP 200 (FastAPI default).
- Errors use Nest's shape `{statusCode, message, error}`; the Vue client reads
  `message` or `detail`.
- User/device/role listing is unpaginated, matching the reference UI.

## Tests, lint and format

```bash
npm run test
npm run test:e2e
npm run lint
npm run format

# frontend type check
cd frontend && npm run typecheck
```

## Project structure

```
src/
  main.ts                  # Bootstrap, CORS, Winston, Swagger, SPA fallback
  app.module.ts            # Root module wiring
auth/                      # JWT auth, guard, strategy, login
users/                     # users CRUD + repository
devices/                   # devices CRUD + role-based filtering
roles/                     # roles CRUD + roledevices relation
events/                    # REST snapshot/publish + ws gateway
news/                      # BR.de traffic news + TTL cache
ai/                        # LLM client, summary, search, data analysis, YOLO bridge
  traffic_detect.py        # Python YOLOv8 sidecar script
common/                    # logging interceptor, DB bootstrap, paging, input utils
test/                      # example module and e2e tests
frontend/
  index.html               # SPA shell, mounts /src/main.ts, favicon links
  vite.config.ts           # dev server :5173, proxies API + WebSocket to :3000
  tsconfig.json            # strict TypeScript config for src and vite.config.ts
  src/main.ts              # app bootstrap after runtime config load
  src/router.ts            # routes + auth guard
  src/{api,auth,config,events,utils,types}.ts
                           # Axios client, auth state, runtime config, WS client,
                           # formatting helpers, shared interfaces
  src/pages/               # Login, Home, Users, Roles, Devices, DevicesMap,
                           # Events, News, AISearch, DataAnalysis
  src/components/          # Layout, Sidebar, BaseModal, AISummary, NewsMap
  public/config.json       # Runtime API_BASE_URL / APP_TITLE
  dist/                    # production build served by Nest
```

Interactive API documentation: <http://localhost:3000/docs>.
