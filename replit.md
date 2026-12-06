# Picture Flashcards

A local-first educational PWA for building a shared picture flashcard catalogue and practising it with a child.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server
- `pnpm --filter @workspace/picture-flashcards run dev` — run the PWA frontend
- `pnpm --filter @workspace/api-server run test:isolation` — test API port collisions and clean shutdown
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `FLASHCARDS_DATA_DIR` — data path override; production defaults to `/var/lib/picture-flashcards`, development to `./data`
- `PORT` or `APP_PORT` — production listener port; the Express server serves both UI and API
- `WEB_PORT` and `WEB_HOST` — Vite development/preview listener settings
- `HOST` — Express bind host; local deployments default to `127.0.0.1`, while Replit defaults to `0.0.0.0`

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- Persistence: server-side JSON catalogue, saved slideshow tests, and processed JPEG files
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

- `artifacts/picture-flashcards` — responsive PWA with `/` playback and `/admin` catalogue management
- `artifacts/api-server/src/lib/card-store.ts` — JSON/file persistence and image conversion
- `artifacts/api-server/src/routes/cards.ts` — flashcard API and image serving
- `lib/api-spec/openapi.yaml` — API contract source of truth
- `artifacts/picture-flashcards/public/manifest.webmanifest` and `service-worker.js` — installable PWA shell

## Architecture decisions

- Cards and saved slideshow tests are shared across devices through JSON files under the persistent data root; processed images live in its `images/` directory.
- Uploads arrive as base64 data URLs so the browser can submit ordinary image files and HEIC files through one simple JSON endpoint.
- HEIC images are converted to JPEG on the server with `heic-convert`; JPEG output keeps playback compatible with tablets and browsers.
- The admin route is intentionally separate from the child playback route, with a subtle adult-access control in playback.

## Product

- Adults can add, edit, crop, categorise, and delete picture cards.
- Children can practise a random card set with title, category filtering, next-card controls, and timed playback.
- The app includes an installable service-worker shell while leaving catalogue requests network-backed for fresh shared data.

## User preferences

- The primary runtime is a locally hosted Raspberry Pi, not a cloud database.

## Gotchas

- The frontend expects the API to be available under the same origin at `/api`; the Pi production server serves both the static frontend and API from one listener.
- Do not move card image bytes into PostgreSQL; the JSON/file store is deliberate for simple Raspberry Pi operation.

## Raspberry Pi operation

The supported local deployment uses one listener for the built frontend and the
Express API. Vite is used only for development and Replit workflows.

Use the four lifecycle scripts below. Production runs as a systemd service,
with the API and built frontend sharing one listener:

- `./install.sh --port 5016` — install locked dependencies, build production assets, and enable the service without starting it
- `./start.sh` — start the service and verify its health endpoint
- `./stop.sh` — gracefully stop the service and verify shutdown
- `./update.sh` — require a clean Git checkout and configured upstream, fetch/pull fast-forward updates, stop, rebuild, and leave the service stopped
- `./install.sh --print-effective-config` — print hosts, ports, paths, health checks, and startup mode
- `./install.sh --check` — fail safely if the configured port is occupied
- `./install.sh --status` — show the owned supervisor, systemd service, and listener
- `./install.sh --logs` — show recent application logs or systemd journal entries
- `./install.sh --uninstall-service` — disable and remove the systemd service

Installation writes `/etc/systemd/system/picture-flashcards.service`,
validates the generated unit with `systemd-analyze verify`, reloads systemd,
and enables it at boot without starting it. The service runs as the invoking
user, restarts after failures, and uses the saved port, host, `/var/lib/picture-flashcards` data directory,
and built frontend. Updates never start the service. The launcher refuses to
kill an arbitrary process because a port is occupied; choose another `--port`
instead.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
