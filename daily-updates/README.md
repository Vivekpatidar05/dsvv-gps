# Daily updates

The HOD's email chain expects a progress note each working day. Everything
needed for one day lives in a dated folder here.

```
daily-updates/
  generate-report.py          the one generator, shared by every day
  2026-08-21/
    update.json               the day's content — the only file to write
    email.md                  ready to paste into the mail client
    DSVV-GPS-Daily-Report-2026-08-21.docx   attachment
```

## Producing a day's update

1. Create the dated folder and write `update.json` (copy the previous day's
   file and replace the content — the shape is described below).
2. Write `email.md` in the same folder.
3. Generate the attachment:

   ```
   cd daily-updates
   python generate-report.py 2026-08-21
   ```

The report is written next to `update.json`. Attach it to the mail, paste the
body from `email.md`, send.

## `update.json`

| Key | Meaning |
| --- | --- |
| `date` | ISO date. Must match the folder name. |
| `title` | One line naming the day's theme. |
| `summary` | Two or three sentences. This is what gets read. |
| `completed` | List of `{ heading, detail }` — what was finished. |
| `technical` | List of `{ heading, detail }` — the engineering account. Omit for a light day. |
| `deployed` | List of `{ what, where, reference }` — anything that went live. |
| `metrics` | List of `{ label, value, note }` — the project's numbers as of today. |
| `next` | List of strings — what happens tomorrow. |
| `blockers` | List of `{ item, impact, needs }`. An empty list prints "None". |
| `commits` | List of `{ hash, message }`. |

Keep it honest. A day with nothing deployed says so; the value of a daily
chain is that the HOD can trust it without asking.
