# tick

A local-first timer suite, entirely in the browser: multiple simultaneous
countdowns with presets, a stopwatch with laps, HIIT/Tabata/EMOM intervals, a
metronome, a world clock, a meeting planner across timezones, a duration
calculator, alarms and a big fullscreen display. No account, no server, no
tracking. It opens straight on your countdowns — no home screen between you and
your timers.

[![Demo: three kitchen timers run at the same time, the next one fills the screen, then rings](docs/demo.webp)](https://tick.maxgfr.fr/)

**→ [tick.maxgfr.fr](https://tick.maxgfr.fr/)**

## The tools

| Key | Tool            | What it does                                                                                                    |
| --- | --------------- | --------------------------------------------------------------------------------------------------------------- |
| `1` | **Countdown**   | Multiple timers at once, an appliance keypad, recent durations, presets, pause/resume                           |
| `2` | **Stopwatch**   | Laps with deltas, tenth precision                                                                               |
| `3` | **Interval**    | HIIT / Tabata / EMOM / Pomodoro — prepare, work, rest, rounds, cooldown, timeline preview, distinct phase beeps |
| `4` | **Metronome**   | 20–300 BPM, 1–12 beat measure, accented downbeat, drift-free lookahead scheduling                               |
| `5` | **World clock** | IANA timezones via `Intl` (zero libraries), day/night indicator, offset from local                              |
| `6` | **Meeting**     | A time everyone can make: working hours per city, a graded 24h grid, and a line you can paste                   |
| `7` | **Alarm**       | Time + weekdays, 5-minute snooze, fullscreen ringing overlay, missed alarms flagged                             |
| `8` | **Calculator**  | Duration arithmetic: `1:30 + 45m - 20s`                                                                         |

`D` opens the fullscreen **Display** — an across-the-room view that picks its
own source: soonest countdown, running interval, or the clock. `,` opens
Settings.

Global keys: `?` shortcuts, `M` mute, `F` fullscreen.

tick is a darkroom enlarger timer: the safelight tints every surface, line and
label, and the luminous figures are the only thing it does not reach. Whatever
is live prints inverted — that is the whole hierarchy, which is why there is no
second accent colour. Nothing animates, anywhere.

Setting a timer is a keypad, not a text field: digits shift in from the right,
so `1` `3` `0` is a minute and a half, and the readout shows what it means
before anything starts. Typing still works — `1:30`, `2m30s` — for whoever
would rather. The last six durations you used sit one tap away, each keeping the name you
gave it and each with a cross to forget it. There is no save step: starting a
timer is the save.

The **Pomodoro** preset is four rounds of 25 minutes with 5-minute breaks, then the long one
(15 minutes, the cooldown). With notifications on, every phase of a minute or more announces
itself while you are in another tab or app.

## Time that doesn't drift

Timers are kept as timestamps, not accumulated ticks: remaining time is derived
from the system clock on every render. Background-tab throttling, a reloaded
page, even a sleeping laptop — the countdown is still right when you look back.
One shared 250 ms ticker drives the UI; audio is scheduled on the Web Audio
clock. State persists in `localStorage` and exports/imports as JSON. Several open
tabs share it: each saves its own changes and picks up the others', timer by
timer.

Removing a timer, a preset, an alarm, a city or a person, resetting the stopwatch
or a workout, and importing a file can all be undone from the bar that appears.

## Privacy

tick is private by architecture, not by policy:

- **No network requests.** The build injects a Content-Security-Policy that
  blocks every outbound origin, and CI re-verifies the built bundle with a
  no-network gate (`pnpm check:network`) — the app cannot phone home because
  the artifact it ships cannot.
- **No accounts, no analytics, no cookies, no tracking** of any kind.
- **Your data stays on your machine** — `localStorage` on your device, moved
  only if you export it yourself.
- **Fonts are self-hosted** (IBM Plex Sans Condensed and IBM Plex Sans, OFL);
  no CDN, no font telemetry, no third-party anything.
- **Meeting share links** are hash fragments, which browsers never put on the
  wire; nothing is uploaded to make one. The link is encoded, not encrypted:
  whoever has it can read the names, cities and working hours in it, and so can
  every chat or mailbox it is sent through.

## Offline

Installable as a PWA: after the first load, tick works with the network off, and
a new version waits for you to press Reload.
Notifications are opt-in from an explicit action; wake lock keeps the display
alive. There is no motion to opt out of.

## Development

```sh
pnpm install
pnpm verify     # typecheck + lint + test + build + privacy gate
pnpm dev
```

Vite + React 19 + TypeScript (strict) + Tailwind 4 + vite-plugin-pwa, tested
with Vitest (426 tests), linted with oxlint, formatted with Prettier. Time
logic lives in `src/engine/` as pure, fully tested functions — no React, no
DOM.

## License

[MIT](LICENSE) · IBM Plex Sans Condensed & IBM Plex Sans under
[OFL](src/assets/fonts/NOTICE.md).
