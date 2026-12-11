# Landing E2E (Playwright)

End-to-end tests for the public slot browser + appointment-request flow. Runs
inside a dedicated Docker container - nothing is installed on your host.

## How it runs

A `playwright-landing` service is defined in [docker-compose.yml](../../docker-compose.yml)
using `mcr.microsoft.com/playwright:v1.49.1-noble`:

- The container starts its **own** Astro dev server (Playwright `webServer`) bound
  to `127.0.0.1:4321`, so the page origin matches the API's loopback CORS rule
  (`^https?://(localhost|127\.0\.0\.1)(:port)?$`).
- The in-container browser fetches the API at `API_BASE_URL` (`http://nginx/api`
  on the compose network). `PUBLIC_API_BASE_URL` is overridden to that value -
  the `landing/.env` default (`http://localhost:8080/api`) is unreachable from
  inside the container, and Vite prioritizes the inline env var.
- The landing app is public/anonymous - no auth, no `storageState`.
- The flow opens on a modality chooser and fetches nothing until one is picked,
  so any spec that needs a grid goes through `chooseModality`.
- `node_modules` lives in a named volume (`landing_playwright_node_modules`).
- Kept out of `docker-compose up` via `profiles: [e2e]`.

## Prerequisites

1. **Docker stack up**: `docker-compose up -d`.
2. **Seeded availability** - the reservation specs need real, future slots:
   ```bash
   docker-compose exec php php bin/console app:seed-schedule
   ```
   `global-setup.ts` fails fast with this exact remedy if no slots are found.

## Running

From the repo root:

```bash
docker-compose --profile e2e run --rm playwright-landing
```

Pass extra Playwright args after the service name:

```bash
docker-compose --profile e2e run --rm playwright-landing \
  npx playwright test reservation-happy-path
```

## Test files

| File                                  | What it covers                                                     |
| ------------------------------------- | ------------------------------------------------------------------ |
| `reservation-happy-path.spec.ts`      | Browse → pick slot → submit request → "Solicitud recibida"         |
| `reservation-form-validation.spec.ts` | Native required + email validation block submission                |
| `slot-browser.spec.ts`                | Availability + weekend gaps, week nav, modality toggle             |
| `next-available-week.spec.ts`         | Stubbed API: rolling window past the calendar week, empty week     |
| `modality-first.spec.ts`              | Modality gate, preselection by zone, browsed modality is submitted |
| `in-person-only-schedule.spec.ts`     | Swaps the schedule for one in-person-only block, then restores it  |
| `schedule-swap-recovery.spec.ts`      | A swap whose restore never ran is still undone by the next one     |
| `reservation-navigation.spec.ts`      | "Cambiar horario" back nav + "Reservar otra cita" restart          |
| `fixtures/helpers.ts`                 | Modality/slot/form helpers + env constants                         |
| `fixtures/schedule.ts`                | Therapist-API schedule swap, baseline, and restore                 |
| `global-setup.ts`                     | Waits for API, asserts availability, records the schedule baseline |

## Env overrides

| Variable              | Default (inside container) |
| --------------------- | -------------------------- |
| `LANDING_URL`         | `http://127.0.0.1:4321`    |
| `API_BASE_URL`        | `http://nginx/api`         |
| `PUBLIC_API_BASE_URL` | `http://nginx/api`         |
| `THERAPIST_EMAIL`     | `therapist@example.com`    |
| `THERAPIST_PASSWORD`  | `VerifyPass1!`             |

(Compose maps `LANDING_API_BASE_URL` → both `API_BASE_URL` and `PUBLIC_API_BASE_URL`.)

## Reports & artifacts

`landing/playwright-report/` (HTML report) and `landing/test-results/`
(per-test traces, video, screenshots-on-failure) are written on every run and
are gitignored.

## The schedule swap

`in-person-only-schedule.spec.ts` needs availability the recurring seed never
produces: a schedule whose only block cannot host an online session. It logs in
as the therapist, deletes the active blocks, creates one in-person-only block,
and restores the originals in `afterAll`. Inactive blocks are left alone, since
the create endpoint cannot recreate them and they generate no slots.

- **The restore target is recorded once, in `global-setup.ts`**, before any spec
  runs. Never snapshot the live schedule as a restore target: a retry after a
  failed restore would snapshot the swap and write it back, and the run still
  reports green.
- **Restore with `restoreBaseline(context)` in `afterAll`, not a `finally`.** A
  timed-out test is not cancelled and keeps sending requests beside its hooks.
  Disposing its context first makes the next one throw.
- **Swapping specs require `workers: 1`** and throw otherwise, because every other
  spec reads the schedule.

If a run is killed mid-swap, the next run's global setup refuses the single
leftover block. A restore killed halfway leaves a partial schedule it cannot
detect. Either way, put the seed back with:

```bash
docker-compose exec php php bin/console app:seed-schedule --force
```

## Test data

Each request uses a unique email (`landing+<timestamp>@e2e.test`). Submitted
requests create REQUESTED appointments in the DB; they don't block slots (only
CONFIRMED appointments do), so reruns keep finding availability.
