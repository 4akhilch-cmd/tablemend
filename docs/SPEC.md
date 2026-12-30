# Tablemend: spec

A small table app, written from scratch as a practice build for Clone Hackathon. It proves one hard workflow: **changing a text column to numbers without losing data by surprise.**

Label shown in the app and README: "Practice build for Clone Hackathon."
Never use another product's code, CSS, icons, images, logo, colours or sample text, and never name one.

## What a visitor sees in 30 seconds
1. A repair list for a college workshop. The "Time needed" column was typed as text, so its footer says it can't be added up.
2. They press "Turn into numbers". Every row shows, in place, the old text and the number it becomes. A bar says how many are clean, how many lose text and how many go blank, and gives the new total. If the column mixes hours and minutes, minutes are counted as part of an hour. The person can switch that off, and then the bar warns that the total will be wrong.
3. They press "Convert". Text becomes right-aligned numbers and the footer shows a total.
4. They press Ctrl+Z (or Undo). Every original comes back.

## Conversion rules 
- "2 hours to install" becomes 2. "1-2 hours" becomes 1. Text with no digits is cleared.
- Decimals and thousands commas are kept ("1,250.5" is 1250.5); a minus sign counts only at the start of the text ("-5" is -5).
- Units are dropped, so the preview warns when a column mixes them.

## Scope
Grid, board, search, one filter, sort, edit, add, delete, range selection, copy and paste, a panel for one row, links to a view or row, 1,000 rows, undo and redo, saving on the device, phone layout.
Out: form view, grouping, converting any column except Time needed, accounts, server, formulas, sharing, dark mode, AI features.
