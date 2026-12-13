# Deployment and email

[SchoolSphere project guide](../README.md)

## Which accounts work online?

The browser loads the frontend from Vercel. It sends requests to Render, which uses the database selected by its own `MONGO_URI`. Docker Compose uses a separate MongoDB volume on the host. Deploying a Git commit transfers application code. It leaves both sets of users, passwords, school records and permissions in place.

- Use the deployed site on every device that needs the live data. Keep Docker for development and synthetic test data. Never run the demo seed on Atlas.
- A school administrator can add a teacher under **People** in the live school. Alternatively the teacher can join with the live teacher code and wait for school approval. New accounts must complete email verification. Assign live classes and privileges separately.
- A platform super admin manages schools. A school administrator manages staff. Use **Forgot password** with a working mailbox on the correct site. A demo-only `.local` inbox cannot receive recovery mail. Replace demo identities and passwords before storing any real records.
- Private setup links expire after one hour and work once. Set a unique password, then complete verification if requested. Keep the link private and delete any local copy after use. A password reset invalidates older sessions and leaves roles and email verification unchanged.
- Sign-in limits apply per normalized account, per API instance, with a 15-minute window. A shared limiter is needed before scaling across instances. Production accepts only the configured frontend origin. The original Render hostname has a fallback to the existing production Vercel address. Always set `CLIENT_ORIGIN` explicitly for a new installation.

Before real student use, confirm outbound verification and password recovery end to end, use separate least-privilege database credentials, rotate exposed credentials, test backup restoration and review the [remaining limitations](limitations.md). Do not paste secrets into a ticket, chat or frontend build.

## Email configuration

For Gmail, set `EMAIL_USER` to the sender address and `EMAIL_PASS` to an app password, not a regular account password. For another SMTP provider, set `SMTP_HOST`, `SMTP_PORT` (usually `587`), optional paired `SMTP_USER`/`SMTP_PASS`, and a provider-verified `MAIL_FROM`, such as `SchoolSphere <school@example.com>`. These options are shown in both environment examples and forwarded by Compose.

`SMTP_SECURE=true` uses direct TLS, normally on port 465. False uses STARTTLS when available; authenticated SMTP requires STARTTLS. If unset/empty, direct TLS defaults on for port 465 and off otherwise. An unauthenticated local relay may omit both SMTP credentials. The shared transport is used for recovery and email-verification links; school notices remain in-app only.

Set `CLIENT_ORIGIN` to the actual UI origin so recovery emails point to the right application. The local Docker demo can use HTTP. Production email links require an HTTPS frontend origin. Configure your reverse proxy/web server to avoid logging reset secrets and use restrictive referrer/cache policies. The API redacts reset URL tokens in its own request log and marks recovery responses non-cacheable.

SMTP configuration and delivery failures produce explicit errors rather than fake success. Automated tests use mocked mail delivery; the recovery restart/browser verification uses a temporary identity-checked hashed challenge. Delivery to a real external mailbox has **not** been verified here and requires valid provider credentials.

New production school accounts require email verification; set `REQUIRE_EMAIL_VERIFICATION=true` to test this locally. Production cannot disable the requirement through that setting. School administrators receive no session or private school codes until verified. Self-registered teachers/students also need separate administrator membership approval; managed members must verify when required. Existing accounts are not automatically locked out or retroactively marked verified. The **Verify email** link requests another email using existing account credentials. Verification links store only a hash, expire after 24 hours, enforce a persisted one-minute resend cooldown and consume once without changing roles or approvals. If delivery fails after account creation, the API explicitly reports that the account was saved and offers the resend path rather than silently pretending registration failed. Standalone OTP/signup APIs now return HTTP 410; they no longer create independent accounts or retain plaintext pending passwords.

## Deploying to Vercel and Render

Deploy **only the frontend to Vercel** and **the API to a Render Node web service**, with a separate persistent MongoDB database such as Atlas. There is intentionally no root-level npm package. Commit and push the deployment changes to the branch connected to both providers before redeploying; local edits do not change a cloud deployment.

### 1. Render: API

For a new service, import the repository as a **Blueprint** using [`render.yaml`](../render.yaml). For an existing service, keep it and update its settings manually; merely adding a Blueprint file does not reconfigure an existing manually created service.

| Render setting | Value |
| --- | --- |
| Service type / runtime | Web Service / Node |
| Root Directory | `backend` |
| Build Command | `npm ci` |
| Start Command | `npm start` |
| Health Check Path | `/api/health` |
| `NODE_VERSION` | `22` |
| `NODE_ENV` | `production` |
| `MONGO_URI` | Your Atlas connection URI, including a database name |
| `JWT_SECRET` | A strong random secret; the Blueprint generates one for a new service |
| `CLIENT_ORIGIN` | Your actual HTTPS Vercel/custom frontend origin, such as `https://your-school.vercel.app` |
| `REQUIRE_EMAIL_VERIFICATION` | `true` |

Let Render supply `PORT`; do not set it to the frontend port or run the API as a static site. The API binds to `0.0.0.0`, reports readiness only after MongoDB/index initialization, and handles Render's SIGTERM shutdown signal. Keep the existing `JWT_SECRET` stable when updating an existing service unless deliberately invalidating all sessions.

`MONGO_URI` must point to a database reachable from Render, **not** `localhost`, `127.0.0.1` or the Docker-only hostname `mongo`. In Atlas, create a database user, URL-encode password characters in its URI and permit your Render service's outbound IP addresses in Atlas Network Access. Give the user the application's database/index-management permissions. A paused cluster, wrong database credentials or blocked network access will prevent readiness; do not bypass the health check to conceal it.

Configure Gmail or generic SMTP as described under **Email configuration**, using dashboard environment variables, never Git-tracked secrets. Production registration requires working email verification.

**Render Free caveat:** the Blueprint's `free` plan is for preview/testing, not a production school. Free services sleep after inactivity, delaying requests and the in-process examination finalizer. Render also blocks outbound SMTP on ports 25, 465 and 587 for Free services. Use a provider-supported permitted SMTP port (for example 2525) or an appropriate paid service for supported SMTP delivery; do not disable mandatory production verification. Gmail's normal SMTP settings will not work on Render Free. See [Render's current limitations](https://render.com/docs/free).

After deployment, open `https://YOUR-API.onrender.com/api/health`. It must return HTTP 200 with `"mongodb":"Connected"` before testing the frontend.

### 2. Vercel: frontend

In the Vercel project's **Settings > Build and Deployment**, configure:

| Vercel setting | Value |
| --- | --- |
| Root Directory | `frontend` |
| Framework Preset | Vite |
| Node.js Version | 22.x |
| Install Command | `npm ci` |
| Build Command | `npm run build` |
| Output Directory | `build` |
| Environment variable | `REACT_APP_API_URL=https://YOUR-API.onrender.com` |

Use your real API URL **without** `/api` or a trailing slash. The variable is a public API address, not a secret; never put MongoDB credentials or `JWT_SECRET` in a `REACT_APP_*` variable. Set it for the intended Production/Preview environments, then redeploy: Vite embeds it at build time, so changing a dashboard value does not update an already-built site.

[`frontend/vercel.json`](../frontend/vercel.json) supplies build settings and SPA rewrites, including direct refreshes on `/school`, `/parent`, verification links and receipt pages. Set Root Directory to `frontend` so Vercel finds that configuration; do not leave stale project overrides pointing to the repository root, `dist`, a Next.js build or an old command such as `CI=false npm run build`.

The backend's `CLIENT_ORIGIN` must match the browser's actual frontend origin. Arbitrary Vercel preview URLs are not automatically authorized. Validate your stable production/custom domain first; Vercel deployment protection can also block public access independently of the app.

### 3. Redeploy and diagnose

1. Deploy the API and confirm its health response.
2. Set the resulting API URL in Vercel, then redeploy the frontend.
3. Open the public frontend, sign in, navigate to a workspace and refresh its URL. In browser Network tools, API requests must go to Render, not to the visitor's `localhost:5000`.

| Failure | Check |
| --- | --- |
| `ENOENT ... package.json` or missing build output | Correct each provider's Root Directory and use the commands above. |
| Build still calls `react-scripts` | Select the Vite framework preset and use `npm run build` with the output directory set to `build`. |
| `Cannot find ... index.js` | Render must run `npm start` in `backend`, which starts `server.js`. |
| Missing `JWT_SECRET` / `MONGO_URI` | Add real Render environment values, then redeploy. Example files are not loaded automatically in the cloud. |
| `querySrv ENOTFOUND _mongodb._tcp...` | The configured Atlas hostname has no resolvable SRV record. In Atlas, confirm the cluster exists and is available, then use **Connect > Drivers** to copy its exact connection string. Replace Render's `MONGO_URI`, fill in the database user's credentials and database name, save and redeploy. Do not guess the cluster hostname. If only one network fails to resolve the exact Atlas hostname, investigate that network's DNS resolver. IP allowlisting and password changes do not repair a nonexistent DNS record. |
| MongoDB selection/authentication/index error, HTTP 503 health | Check Atlas credentials, permissions, cluster availability and allowed outbound IPs in Render's runtime logs. |
| UI loads but login/API fails | Check the built `REACT_APP_API_URL`, exact `CLIENT_ORIGIN`, backend health and Free-service cold starts. |
| New account saved but verification email fails | Check the SMTP provider/credentials/port and Render plan restrictions; resend verification rather than creating duplicate accounts. |

Local checks use Node 22 and include `npm ci --dry-run` lockfile checks (not fresh installs), the strict CI build, the application tests and a real production-mode API startup/shutdown smoke test. They do **not** prove that your provider accounts, current dashboard settings, Atlas allowlist or external mail delivery are configured. If deployment still fails, inspect the **first error** in Vercel Build Logs or Render's Build/Runtime Logs; redact credentials and reset/verification links before sharing logs.
