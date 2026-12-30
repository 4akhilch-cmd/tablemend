# Rules for coding agents

- Read `docs/SPEC.md` first. Don't add features outside it.
- `src/core` holds the rules as plain functions. Components never decide what a value becomes.
- Every edit is a `Command` with an exact inverse. Never change the table any other way.
- Functions up to 40 lines, files up to 250, no copied blocks. ESLint and jscpd enforce this.
- Write the test first for anything in `src/core`.
- Accessibility: keyboard for everything, visible focus, 4.5:1 contrast, works at 360px, no movement with reduced motion.
- Before finishing: `npm run check`.
