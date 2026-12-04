# Capisco frontend

The web frontend of Capisco, an open-source platform for building internal
applications: App Builder, workflows, data sources and datasets,
administration, assistant, reports, connectors, scripts and staging.

Built with React, Vite and Tailwind CSS.

## Getting started

```bash
npm ci --legacy-peer-deps
npm run dev        # development server on http://localhost:3000
```

The frontend talks to the Capisco backend. Copy `.env.example` to
`.env.development` and set the backend URL:

```env
REACT_APP_BACKEND_URL=http://localhost:8081
```

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` / `npm start` | Vite development server |
| `npm run build` | Production build into `build/` |
| `npm run preview` | Serve the production build locally |
| `npm test` | Unit tests (Vitest, jsdom) |
| `npm run lint` | ESLint over `src` |
| `npm run test:e2e` | Playwright smoke tests against a running stack |

Type check: `npx tsc --noEmit`.

## Further reading

- [WIDGET_SDK.md](WIDGET_SDK.md) - building custom App Builder widgets
- [UI-STYLE.md](UI-STYLE.md) - UI conventions

## License

Apache License 2.0.
