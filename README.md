# FocusGrid — Intelligent Study Planner

A self-contained student planner built with React, TypeScript, Vite, and Tailwind CSS. All application data is stored in the browser with `localStorage`; no account, backend, API key, or external service is required.

## Run locally

Requirements: Node.js 20.19+ (or a current Node.js LTS release) and npm.

```bash
npm install
npm run dev
```

Open the local URL printed by Vite (normally `http://localhost:5173`).

## Production build

```bash
npm run build
npm run preview
```

The production site is generated in `dist/`.

## Scheduler checks

```bash
npm run test:scheduler
```

The scheduler tests cover deadline priority, conflict avoidance and recovery gaps, missed-session replacement, completed-session preservation, and insufficient capacity reporting.

## What is included

- Dashboard with today's study blocks, upcoming deadlines, and progress summaries.
- Subject and task management (create, edit, complete, reopen, and delete).
- Weekly calendar with manual study-session management.
- Priority-based timetable optimizer using deadline urgency, task difficulty, priority, estimated workload, study availability, daily limits, and session length.
- Adaptive replanning that preserves completed and locked sessions, replaces missed/unlocked planned blocks, and previews unscheduled work before changes are applied.
- Pomodoro focus timer with short and long break modes.
- Progress summaries and subject-level study-time breakdowns.
- Browser persistence plus JSON export/import.
- Responsive navigation for desktop, tablet, and mobile.

## How the scheduling engine works

The scheduler scores each open task using its deadline distance, declared priority, difficulty, and estimated workload. Tasks are processed in descending priority order. Remaining work is split into focused blocks (normally 50 minutes) and placed on available study days in half-hour start-time increments. Daily study limits, the configured study window, existing fixed sessions, and a ten-minute recovery gap are respected. Completed and locked sessions are immutable. Missed sessions do not count as completed work and can be placed again. Any workload that cannot fit in the seven-day planning window is returned with an explanation rather than silently discarded.

The algorithm is deterministic in placement; generated session identifiers are derived from the task and time slot.

## Data and privacy

Data stays in the browser's local storage. Clearing site data or switching browsers/devices will not transfer the planner automatically, so use **Export backup** periodically. JSON import validates the basic data structure and subject references before replacing the current workspace.

## Free deployment with Vercel

1. Push the project folder to a GitHub repository.
2. Sign in to Vercel and choose **Add New → Project**.
3. Import the repository. Vercel should detect Vite automatically.
4. Use `npm run build` as the build command and `dist` as the output directory.
5. Deploy. No environment variables are needed.

The project is a standard Vite React application and can also be opened in any compatible React/Vite workspace.
