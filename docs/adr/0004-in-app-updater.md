---
status: accepted
---

# In-app updater, installing signed APKs from GitHub Releases

The Android app (ADR 0003) updates itself: it checks GitHub Releases, shows what is new, downloads the APK and hands it to Android's installer. Obtainium still works, but the owner no longer needs to open another app.

The design, the reasons and the checks are the same as in tmy_todo's ADR 0005 (`tmy_todo/docs/adr/0005-in-app-updater.md`); read it for the details. The module was copied as is, so only what differs here is listed below.

## What is specific to this app

- **Repository and asset:** `tmy-code/tmy_fitness`; the workflow publishes `tmy_fitness-1.N.apk` and `tmy_fitness-1.N.apk.sha256`. The release title stays `TMY Fitness 1.N`. A release without both files is ignored by the app.
- **Where:** `src/client/updater/` (settings in `config.ts`, French texts in `texts.ts`, addressed as "vous" like the rest of the app) and `android/app/src/main/java/com/tmycode/updater/`. The block « Application / Vérifier les mises à jour » sits in Réglages, Android app only; the screen is `#/reglages/mise-a-jour`.
- **Automatic opening:** the « Nouvelle version » screen opens by itself only from the home screen, once per session, and never while an Entraînement is in progress (a brouillon exists, see `brouillon.ts`) or while the user is typing. It waits until nothing blocks it.
- **Release notes:** the PR titles since the previous release, written in French.
- **One tap (differs from tmy_todo):** « Mettre à jour » downloads, checks the SHA-256 and installs with no other tap in the app. The install goes through a `PackageInstaller` session (`UpdateInstaller.java`, result in `UpdateInstallReceiver.java`) with `USER_ACTION_NOT_REQUIRED` and the `UPDATE_PACKAGES_WITHOUT_USER_ACTION` permission, instead of `ACTION_VIEW`. A session makes the app its own installer of record, so from Android 12 the next updates need no Android confirmation window. The first session install, while the system installer is still the installer of record, shows that window once. If a session cannot be created, the app falls back to `ACTION_VIEW`. If the download ends while the app is in the background, the install starts when the user comes back.

## Consequences

- Losing the signing key (ADR 0003) means no update can be installed over the existing app.
- The first release that contains the updater must still be installed through Obtainium or adb.
