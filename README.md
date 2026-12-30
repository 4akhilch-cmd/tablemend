# Tablemend

A small table app that turns a messy text column into numbers, shows what will change first, and undoes it in one step.

A practice build for [Clone Hackathon](https://hax.baby/clone). The idea comes from existing table apps. No code, text or assets were taken from any of them.

**Try it:** https://tablemend.vercel.app (no login)

1. Press **Turn into numbers** on the "Time needed" column.
2. Look at the old and new values, then press **Convert column**.
3. Press **Ctrl+Z**, or Undo on a phone. Every original comes back.

![The preview showing old text and new numbers side by side](docs/preview.png)

## Why this workflow

Table apps can change a text column to numbers by keeping the first number they find and clearing the rest. One click can lose text in every row, so this one shows a preview first.

| Text                 | Becomes                                                                   |
| -------------------- | ------------------------------------------------------------------------- |
| `2 hours to install` | 2                                                                         |
| `1-2 hours`          | 1                                                                         |
| `45 min`             | 0.75, because the column mixes hours and minutes. You can switch this off |
| `ask Ravi`           | blank                                                                     |

## How it works

- **One set of records.** The table and the board read the same rows, so moving a card changes the cell.
- **Every edit is a command with its opposite.** Undo runs the opposite. Converting a whole column, or pasting many cells, is one step.
- **Ranges.** Shift+arrows, Shift+click or dragging selects cells to copy, fill, clear or add up. Pasting past the last row adds rows.
- **Long lists.** The grid draws only the rows you can see. Press **Try it with 1,000 rows** at the bottom to check.
- **Links.** `/board` opens the board and `?record=<id>` opens one row, so refresh and Back work.
- **Saved on your device** with IndexedDB. If saving fails, the change stays on screen and you can retry. Add `?storage=fail` to the address to see it.

| Folder           | What is in it                                                  |
| ---------------- | -------------------------------------------------------------- |
| `src/core`       | Conversion, commands, undo, filters. Plain functions, no React |
| `src/lib`        | Saving and syncing between tabs                                |
| `src/hooks`      | State                                                          |
| `src/components` | The screens                                                    |

## Not included

Converting any column except Time needed, form view, grouping, accounts, a server, formulas, sharing and dark mode.

Built in one day, 30 December 2026, in one long session. That is why the commits are close together.

## Run it

```bash
npm install
npm run dev
npm run check   # lint, duplicate code, types, unit tests, build, browser and accessibility tests
```

## Tools used

Claude Code planned, reviewed and tested it. Google Antigravity wrote most of the code. Font: Schibsted Grotesk (OFL).
