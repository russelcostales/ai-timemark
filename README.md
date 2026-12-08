# Timemark

A desktop timesheet for AI-assisted work. Timemark watches the `time.log` files written by the time-marking SOP and shows the time logged per day, in a week calendar modelled on Toggl's timesheet.

![Timemark week view](docs/screenshot.png)

## What it does

- Watches any number of project folders. Each folder's `time.log` becomes a colored project.
- Shows new entries live while it runs, in a week calendar or a list grouped by day, with day, week and project totals.
- Totals switch between **Elapsed** (the default: overlapping sessions count once, so it is clock time) and **Logged** (every session counts in full, even when sessions overlap).
- Keeps every entry it reads in a local SQLite database, so your history survives if a log is deleted, truncated or replaced.
- Ships the time-marking SOP and its script as a download, so any project can start logging.

Only entries with a note of what was worked on are shown. Lines without a note are skipped.

## Install

Requires Node 22.13 or newer.

```sh
npm install
npm start
```

To build an installer (`.exe` on Windows, `.dmg` on macOS, `AppImage` on Linux) into `dist/`:

```sh
npm run dist
```

## Logging time

1. In Timemark, click **Download SOP** and choose your SOP folder. It writes `time-marking.md` and `time_mark.py`.
2. Set `ZONE` in `time_mark.py` to your time zone, and replace `<absolute path>` in `time-marking.md` with the script's real path.
3. Link the SOP from your own SOP index, and add the [guard](#guard) to your agent's instructions.
4. In Timemark, click **Add project** and pick the folder that holds `time.log`.

The agent then marks every response:

```sh
python3 /path/to/time_mark.py start
python3 /path/to/time_mark.py end "login form validation #12"
```

Each response appends one line:

```
2026-12-07 09:12:03 09:40:11 28.1 61.4 login form validation #12
```

The fields are date, start, end, minutes, the day's running total, and the note, which is the rest of the line. `end` refuses an empty note and keeps the start, so it can be run again. A response that runs past midnight ends on the next day.

### Guard

An SOP is only read once the agent is already working, so by then it has usually planned and read files before the start mark. The start is then logged late. The start mark has to sit in the instructions the agent reads before its first step:

| Agent | Put the guard in |
| --- | --- |
| Claude (Projects) | Project instructions |
| Claude Code | `CLAUDE.md` |
| Codex, other agents | `AGENTS.md` |
| Cursor | `.cursor/rules` |

Copy it and replace the paths:

```
MANDATORY GUARD: Immediately run python3 /path/to/time_mark.py start upon receiving every user request. This is a blocking prerequisite. Do not reason, plan, investigate, read files, delegate, or run any other tool beforehand. Do not include the start marker in a plan; run it before planning. Immediately display the returned start time to the user, then read /path/to/your/sop/index.md and proceed. If the marker fails, stop. When finished, run python3 /path/to/time_mark.py end "<what was worked on>" and display its returned time as the final line of the response.
```

## Branding

- **Logo:** replace `src/renderer/assets/logo.svg`. To use a PNG, change the `src` of `.brand-logo` in `src/renderer/index.html`.
- **App icon:** run `npm run icon` to render the logo to `build/icon.png`, or `npm run icon -- path/to/logo.png` for another file.
- **Name:** `productName` in `package.json`, and `.brand-name` in `src/renderer/index.html`.
- **Accent color:** `--accent` in `src/renderer/styles.css`.

## Data

The database is `timemark.db` in the app's user data folder:

| OS | Path |
| --- | --- |
| Windows | `%APPDATA%\Timemark` |
| macOS | `~/Library/Application Support/Timemark` |
| Linux | `~/.config/Timemark` |

Logs are only read. Removing a project deletes its stored entries from Timemark, never its log. Logs are polled once a second because native file events do not fire for files written from a VM or a network share, where agent logs often live.

## Project layout

```
sop/              downloadable time-marking SOP and script
src/core/         parser, SQLite store, log watcher, SOP export (no Electron)
src/main/         Electron main process and preload bridge
src/renderer/     the UI (plain HTML, CSS and JS)
scripts/          icon generator
test/             node:test suites
```

## Tests

```sh
npm test
```

## License

MIT. Inter is bundled under the SIL Open Font License (`src/renderer/assets/fonts/OFL.txt`).
