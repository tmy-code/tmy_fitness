---
status: accepted
---

# The end-of-rest alert is a local notification

A rest must still alert with the screen locked or the app in the background. The Android app sets an exact alarm with a notification through `@capacitor/local-notifications`, from the single place where the Brouillon is saved, so starting, lengthening, skipping, abandoning and finishing are all covered.

## Considered Options

- **Our own Java plugin** — rejected: the official one already covers permission, channel, exact alarm in Doze, tap handling and cancelling.
- **A foreground service with a countdown notification** — rejected: Android keeps the time itself, so nothing needs to keep running.

## Consequences

- The manifest declares `USE_EXACT_ALARM`, granted at install on Android 13+. With `SCHEDULE_EXACT_ALARM` only, Android 14+ would open a settings page at each rest.
- The alarm is set 1 s after the end of the rest. A visible rest screen beeps at 0 and cancels it; a hidden one does nothing, so there is never a double alert.
- The sound follows the phone's notification settings, and a force-stopped or "deep sleep" app loses its alarms.
