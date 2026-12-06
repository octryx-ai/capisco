# Contributing to Capisco

Thank you for helping. Capisco is an alpha: things change fast, so a short note before a big change saves work on
both sides.

## Issues

- **Bugs:** what you did, what you expected, what happened, and your version or commit.
- **Ideas:** describe the problem before the solution.
- **Security problems:** never in an issue; see [SECURITY.md](SECURITY.md).

## Pull requests

`main` holds the released version; work for the next release happens on the version branch (for example `0.1.1`).
Fork the repository and open your pull request against that version branch. Please:

1. Open an issue first for anything bigger than a small fix, so we can agree on the approach.
2. Keep a pull request to one change, with tests for what it changes.
3. Run the checks before you push: `./gradlew test` in `backend/` (needs Java 25), `npx tsc --noEmit`, `npm run lint` and
   `npx vitest run` in `frontend/`.
4. New user-facing text goes through translation keys with an English default; other languages are added in the
   i18n module (Administration → Languages).

Please follow the [Code of Conduct](CODE_OF_CONDUCT.md). By contributing you agree that your contribution is licensed under the Apache License, Version 2.0.
