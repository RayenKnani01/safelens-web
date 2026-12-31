# DerrickSafe Web
React + Vite + TypeScript back-office (supervisors, HSE managers, admins).

```bash
npm install
npm run dev   # http://localhost:5173 (proxies /api to :3000)
```

## Live updates
`src/lib/live.ts`: one WebSocket (`/api/live`, proxied by Vite) while someone is signed in. A page calls `useLive(["incidents"], load)` to read its data again when the server says it changed. "En direct" at the top shows the state; the old timers stay as a fallback.

## Accounts
The Users page is open to administrators, HSE managers and supervisors. The server decides who sees whom and returns, for each account, what the signed-in person `can` do; the page only shows those buttons.
