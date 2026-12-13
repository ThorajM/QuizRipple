# SchoolSphere

SchoolSphere is a school management demo built with React, Vite, Express and MongoDB. It includes school registration, role-based workspaces, attendance, timetables, assessments, examinations, results, family access and school services.

**Use synthetic data for the demo.** Review the [current limitations](docs/limitations.md) before planning a school rollout.

| I want to… | Start here |
| --- | --- |
| Run the demo | [Docker](#docker-run) · [Demo accounts](#schoolsphere-demo-accounts) |
| Develop locally | [Local setup](#local-setup) · [Project structure](#project-structure) · [Commands](#commands) |
| Set up a school | [School guide](docs/school-guide.md) · [Roles and permissions](docs/school-guide.md#staff-roles-and-permissions) |
| Customize a workspace | [School identity](docs/school-guide.md#school-identity) · [Calendar](docs/school-guide.md#school-calendar) · [Report cards](docs/school-guide.md#report-cards) |
| Prepare tests and exams | [CSV and JSON templates](docs/assessments.md#assessment-question-templates) · [Scheduled examinations](docs/assessments.md#scheduled-examinations) |
| Check the project | [Tests and regression coverage](docs/testing.md) |
| Configure hosting and mail | [Vercel, Render and SMTP](docs/deployment.md) |

## Docker run

Start a Docker engine and check that `docker compose version` responds. On macOS you can start Docker Desktop or run `colima start` with Colima installed. Run the remaining commands from the repository root.

Create the root `.env` if it is missing. This command generates a JWT signing secret and keeps an existing `.env` intact.

```bash
test -e .env || (umask 077; printf 'JWT_SECRET=%s\n' "$(openssl rand -hex 32)" > .env)
```

The website defaults to port 3000. If another app is using that port, add `FRONTEND_PORT=3002` to the root `.env` and open http://localhost:3002. On a phone connected to the same network, use the Docker host's network address with that port. Set `CLIENT_ORIGIN` to the address you want in account emails. See [the Compose environment example](.env.example) for optional email settings.

```bash
docker compose up --build -d --wait
```

To load [sample accounts and records](#schoolsphere-demo-accounts) into an isolated demo database, run `docker compose exec backend npm run seed`. This optional command resets the demo passwords and signs those accounts out.

Compose starts MongoDB, waits for the API to connect to it, then starts the frontend. The browser connects to Nginx on the published frontend port. Nginx serves React and forwards `/api/` requests to the API, which connects to `mongo:27017` on the internal Docker network. The website's `/api/health` endpoint checks that this path reaches a ready API and database.

Use `docker compose ps` to check container health and `docker compose logs --tail=100` to diagnose startup problems. Use `docker compose down` to remove the running stack. MongoDB keeps its records in the `mongo_data` volume across stops, rebuilds and ordinary `down` runs.

## SchoolSphere demo accounts

These accounts belong to the local demo. [See how sign-in works after deployment](docs/deployment.md#which-accounts-work-online).

For development outside Docker, set the backend's `MONGO_URI` to a dedicated demo database, such as `mongodb://127.0.0.1:27017/schoolsphere_demo`. Run `npm run seed` in `backend`, then start the API and frontend using [local setup](#local-setup). Sign in with any of these accounts.

| Role | Email | Password |
| --- | --- | --- |
| Super Admin | superadmin@schoolsphere.local | SuperAdmin123! |
| School Admin | admin@demo-school.local | Admin123! |
| Teacher | teacher@demo-school.local | Teacher123! |
| Student | student@demo-school.local | Student123! |
| Parent | parent@demo-school.local | Parent123! |

The seed uses synthetic data for Class 10 in the current April–March academic year. The demo school uses the Asia/Kolkata time zone. It includes a linked parent and student, an assigned mathematics teacher, a timed assessment, homework, study material, a welcome notice, a family open house, an attendance record, a Monday timetable and a library title.

For a quick walkthrough, sign in as the student and complete **Class 10 algebra practice** in **My Tests**. Then sign in as the teacher to see the submission in **Results**, or as the parent to see it under **My Children → Assessment progress**.

Use the seed only with an isolated development database. Rerunning it resets the demo account passwords and signs those accounts out. It keeps existing sample activity and assessment deadlines. Use a fresh demo database for a new walkthrough with fresh deadlines. If you set `SUPERADMIN_PASSWORD`, sign in with that password instead of the table default. Seeding is disabled in production.

After sign-in, super admins go to `/platform`, school admins, teachers and students go to `/school`, and parents go to `/parent`.

## Local setup

Use Node.js 22.12 or later in the 22.x series, npm and a running MongoDB server. Configure an SMTP provider if you want the demo to send account emails.

1. Copy `backend/.env.example` to `backend/.env` and set `MONGO_URI` and a strong random `JWT_SECRET`. Configure Gmail using `EMAIL_USER`/`EMAIL_PASS`, or [SMTP](docs/deployment.md#email-configuration). Set `CLIENT_ORIGIN` to the frontend's origin.
2. Leave `REACT_APP_API_URL` empty for local development. The frontend proxies API requests to `127.0.0.1:5000`. Set the variable to the API origin when the frontend and API are hosted separately.
3. Install dependencies with `npm ci` in both `backend` and `frontend`.
4. Start MongoDB, then run `npm run dev` in `backend` for automatic API restarts during development (`npm start` runs without watching).
5. Run `npm start` in `frontend` and open `http://localhost:3000`.

Alternatively, in VS Code choose **Tasks: Run Task > SchoolSphere: Start application** to start both development services. Do not start duplicate instances on the same ports.

To open the demo on a phone connected to the same network, use the **On Your Network** address printed by the frontend server. Keep `REACT_APP_API_URL` empty and leave both services running. For email links opened on the phone, use that same frontend address in the API's `CLIENT_ORIGIN`.

Do not commit `.env` files or real credentials. Gmail app passwords require an appropriately configured Google account. Email delivery is required for password reset and production school-account verification. Local development defaults to `REQUIRE_EMAIL_VERIFICATION=false`; new accounts are not falsely marked verified.

## Project structure

| Path | What belongs here |
| --- | --- |
| `frontend/src/index.jsx` and `App.jsx` | React entry point, routes and session handling |
| `frontend/src/features/` | Feature components with their tests and styles. Shared CSV and JSON import code lives in `questions/`. |
| `frontend/src/workspaces/` | School, parent and platform portals, dashboard and navigation |
| `frontend/src/shared/` | API client, theme preference, shared artwork and interface components |
| `frontend/src/styles/` | Global styles and theme variables |
| `frontend/public/` | Browser icon, manifest and robots file |
| `backend/server.js` and `seed.js` | API startup and the optional demo data command |
| `backend/routes/` and `middleware/` | HTTP endpoints, authentication and role checks |
| `backend/services/` | Access rules, email, sessions, grading and exam scheduling |
| `backend/models/` and `migrations/` | MongoDB schemas and index migrations |
| `backend/data/` | Public example collections served by the API |
| `backend/test/` | API unit and integration tests |
| `docs/` | User guides, testing, deployment and known limitations |

Run npm commands in the relevant application directory. The root `Dockerfile` builds the API. The frontend uses `frontend/Dockerfile` and `frontend/nginx.conf`. Docker Compose connects both services to MongoDB. Each application has its own package manifest and lockfile.

## Commands

| Directory | Command | Purpose |
| --- | --- | --- |
| `backend` | `npm start` | Start the API |
| `backend` | `npm test` | Run backend tests |
| `frontend` | `npm start` | Start the development UI |
| `frontend` | `npm run build` | Create the production UI build |
| `frontend` | `npm test` | Run frontend tests |
| `frontend` | `npm run lint` | Check the React and JavaScript source |
