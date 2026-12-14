# 0016. Web app stack and structure

- **Status:** accepted
- **Date:** 2026-12-14

## Context
The brief asks for a React + TypeScript front end: drops with search, filters and countdowns, reserve, checkout,
and My purchases. The user named the libraries: **React, Redux, redux-saga, React Router and MUI**, and asked for the folder
layout from "Recommended Folder Structure for React 2025" (dev.to, Pramod Boda). The UI enforces nothing: every invariant
(CLAUDE.md 1–8) is enforced by the api; the UI only reflects it.

## Options considered
- **Build tool:** Vite / Create React App (unmaintained) / Next.js (SSR not needed behind nginx).
- **Redux style:** Redux Toolkit `createSlice` / hand-written reducers. **Side effects:** redux-saga (user's choice) / RTK Query / thunks.
- **Where Redux code lives:** inside each feature (`features/auth/authSlice.ts`, `authSaga.ts`, `authApi.ts`) /
  central `store/slices` and `store/sagas`. The article shows both.
- **Tests:** unit + saga tests / plus a Playwright E2E / minimal.
- **Look:** dark gaming theme / plain light MUI.
- **Serving:** nginx with a proxy (one origin) / the SPA calling the api cross-origin with CORS.

## Decision
- **Vite + React 19 + TypeScript**, **Redux Toolkit** slices with **redux-saga** for every side effect (REST calls and the Socket.IO
  stream through an `eventChannel`; countdowns tick in a small `useServerNow` hook on the server's clock, since a per-second
  timer is view state, not a side effect), **React Router 7**, **MUI 9** with a dark theme
  (`styles/theme.ts`). API types come from `@dropvault/shared` (generated from `openapi.yaml`).
- **Folders** (the article's layout, slices inside features, as the user chose):
  `app/` (entry, providers) · `assets/` · `components/common/` · `layouts/` · `features/<name>/` (slice, saga, api, selectors,
  components, `index.ts`) · `pages/` · `routes/` (`AppRoutes`, `ProtectedRoute`) · `services/` (`http.ts`) · `store/` (only combines
  reducers and sagas) · `hooks/` · `styles/` · `config/` · `utils/` · `test-utils/`. Component folders are PascalCase with an `index.ts`; tests sit next to the code.
- **Tests:** Vitest + React Testing Library (jsdom) for reducers and components, **redux-saga-test-plan** for sagas.
- **Serving:** nginx on `:8080` serves the build and proxies `/api` and `/socket.io` to the api, so the browser sees one origin:
  the `SameSite=Lax` cookie works with no CORS, and the socket origin check (ADR-0012) passes. The Vite dev server (`:5173`)
  proxies the same paths; compose allows that origin for sockets.
- `ProtectedRoute` waits for the start-up `GET /me` before redirecting, and the login page only follows a same-app `next` path
  (no open redirect). Both are conveniences: the api answers 401/404 regardless.

## Trade-off accepted
- No end-to-end browser test; the api's HTTP tests carry the proofs, and the UI flow is checked by hand. A Playwright run could be added later.
- One JS bundle (~530 kB minified, ~170 kB gzipped) with no code splitting: fine for a demo store.
- Sagas add boilerplate compared with RTK Query; the user chose them, and they fit the socket stream and timers well.
