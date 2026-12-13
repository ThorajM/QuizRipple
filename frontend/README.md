# SchoolSphere frontend

Use Node.js 22.12 or later in the 22.x series. Run `npm ci` and `npm start` here, then open [the local workspace](http://localhost:3000). Start the API on port 5000 in a second terminal. Vite proxies `/api` and `/data` to the API.

| Command | Purpose |
| --- | --- |
| `npm start` or `npm run dev` | Run Vite with React Fast Refresh |
| `npm test` | Run Jest and React Testing Library |
| `npm run lint` | Check React hooks, JSX and JavaScript |
| `npm run build` | Create the static site in `build/` for Docker or Vercel |

Leave `REACT_APP_API_URL` empty for Docker or the local proxy. When hosting the API separately, set this public URL before building. Keep server credentials out of frontend configuration.

## Source layout

- `src/App.jsx` defines the routes. The three role-specific portals live in `src/workspaces/`.
- `src/features/` groups each feature with its components, styles and tests. Look in `legal/` for Privacy and Terms, `certificates/` for verification, and `questions/` for the shared CSV and JSON import code.
- `src/shared/` contains the API client, shared interface components and appearance preferences.
- `src/styles/` contains the base styles and theme variables.

The [project guide](../README.md) covers Docker, demo accounts, access control, school workflows and deployment.
