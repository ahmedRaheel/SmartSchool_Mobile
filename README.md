# SmartSchool Mobile v2

Professional React Native + TypeScript + Expo client for the SmartSchool SaaS platform.

## Functional mobile scope

Dashboard, Students, Academics, Teachers, Examinations, Attendance, Finance, HR & Payroll, Library, Transport, Communication, AI Intelligence, Reports and Settings are included. The mobile client also provides global search, notifications, parent-teacher chat, student detail, AI Tutor/grade-prediction mock experiences and role-aware login.

Generic module records now support a real local lifecycle: create, search, open, edit, save, reopen and delete. Changes, notification read state and sent chat messages persist through app restarts using AsyncStorage.

## Demo login (explicit opt-in)

Copy `.env.example` to `.env.local` and set `EXPO_PUBLIC_USE_MOCKS=true` to enable the isolated demo. Without that flag, the app opens the native live workspace described below. Do not enter actual student or school data into demo mode.

Email: `admin@smartschool.demo`
Password: `SmartSchool@2026`

## Install

```powershell
npm install
npx expo install --fix
```

## Run web

```powershell
npx expo start --web --clear
```

The web dependencies `react-dom`, `react-native-web`, `@expo/metro-runtime`, `expo-font` and `expo-asset` are declared to avoid the Metro web-resolution problem encountered in the earlier version.

## Run Android

```powershell
npx expo start --android
```

or run `npx expo start` and scan the QR code with Expo Go.

## Live native workspace (Phase 2)

Set `EXPO_PUBLIC_USE_MOCKS=false`, `EXPO_PUBLIC_IDENTITY_BASE_URL` to the real HTTPS Duende issuer, and `EXPO_PUBLIC_API_BASE_URL` to the real HTTPS API URL ending in `/api`.
The native Android/iOS build uses the registered public `smartschool-mobile` authorization-code client with PKCE and redirect `smartschool://oauth/callback`. Verify the persisted client registration matches the configured redirect before testing. Use a custom development or installed app build (not Expo Go). Live web login is intentionally unavailable in this native app; use SmartSchool React.

Backend profile authorization increment must be deployed first: `GET /api/profiles/me` verifies bearer identity and exposes authorized actor identifiers. The mobile workspace uses only this server response with existing read endpoints for school administrators/principals, parents, students, teachers, drivers and examiners. Account roles without a supported dashboard are clearly marked unavailable. Password-change-required and impersonated accounts cannot enter the workspace. No demo screen is mounted in live mode. Live communication is available to school-scoped accounts, including those without a specialized dashboard.

Tokens are intentionally memory-only; closing the app or token expiration requires sign-in again. Local sign-out clears app session; subsequent login explicitly requests authentication rather than silently reusing prior browser SSO. Full provider end-session and secure refresh rotation, broader role-specific writes, OS-level push notifications, device validation and release certification remain follow-up work.

Run `npm ci`, `npm run typecheck`, `node --test tests/*.test.mjs` with Node 24, and `npx expo install --check`. Sign-in and data authorization require an approved test deployment and real device/emulator; do not use actual student data in the demo.

## Live communication (Phase 3)

Requires the backend recipient-authorization changes. The native app loads the authenticated account’s notification inbox (paged), unread count, conversations and messages from the existing API. It can mark individual/all notifications and conversations read, and send text messages to existing conversations. SignalR invalidates the active view; a 15-second foreground REST refresh is the fallback. It never uses local demo messages or opens server-provided action URLs. No background notification delivery or conversation creation is included in this release.

An uncertain send is not automatically retried: check conversation history before resending. Tokens remain memory-only. Validate notification receipt and reconnection using an installed device and two real test accounts after deploying the approved backend.
