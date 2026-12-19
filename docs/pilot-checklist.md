# Pilot checklist

The steps to run the pilot end to end (`p9-auto-update`, G6, D75). The steps are done in order, by the person who runs the pilot, at the keyboard. The app does not carry this list. Each step names the document that says how to do it: `docs/releasing.md` for the release and its files, `docs/pilot-metrics.md` for the metrics, and `docs/accessibility-checks.md` for the screen-reader checks.

## 1. Cut a release

- [ ] Bump `version` in `package.json` to the new version, and push the tag `v<version>` (it must be exactly `v` plus that version).
- [ ] Wait for the release workflow to finish on Windows, macOS and Linux. Its draft release holds the installers, the update files (`latest*.yml` and the blockmaps), `SHA256SUMS.txt` and the notes.
- [ ] Read the draft's notes, and publish the draft by hand. An installed app sees a release only after it is published (`docs/releasing.md`).

## 2. Check `SHA256SUMS.txt`

- [ ] Download `SHA256SUMS.txt` from the published release.
- [ ] Hash each installer you downloaded, and check that each line matches. The file lists installers only; the update files are not in it.

## 3. Install and first run on each OS

- [ ] Windows: install the NSIS installer and start the app. If SmartScreen warns, use "More info", then "Run anyway" (the build is unsigned until the signing secrets exist).
- [ ] macOS: open the dmg, drag the app to Applications, and open it. An unsigned build is blocked on first open: use the steps in `docs/releasing.md` (Control-click, Open, then confirm) or remove the quarantine flag as that document says.
- [ ] Linux: make the AppImage executable and start it. Install the deb on a separate machine or a clean user to check the deb path.
- [ ] On each OS, the app opens, the Projects page shows, and Ctrl/Cmd+K opens the action menu.

## 4. Take the two-week baseline

- [ ] Follow `docs/pilot-metrics.md` to take the two-week baseline by hand: the median time from spec ready to spec approved, and the other four metrics, over the two weeks before the pilot's first build.
- [ ] Save the baseline in the Pilot metrics section of the Usage and budgets tab.

## 5. Update from N to N+1 on Windows and AppImage

This is the first real update, and it needs two published releases. Run it once for each of Windows and the AppImage.

- [ ] Install release N (the older version) on the machine, and start it.
- [ ] Publish release N+1 (the newer version) if it is not published yet.
- [ ] Check for updates from the Ctrl/Cmd+K menu ("Check for updates"), or wait for the check at start (10 seconds after the app opens).
- [ ] The bar shows "Version `<v>` is ready. Restart to update." Open "What's new" and read the notes as plain text.
- [ ] Choose "Restart to update". The app restarts on release N+1, and the Updates section shows the new version.
- [ ] Note the result in the progress file's follow-ups (`docs/phases/phase-09-progress.md`), with the two versions and the OS.

## 6. Check that macOS and the deb show "available"

- [ ] On unsigned macOS, install release N, then publish N+1 and check for updates. The bar must say "Version `<v>` is available.", and "Open release page" must open the release page of N+1. It must not offer a restart.
- [ ] On the deb, do the same. The bar must say "available" and open the release page. It must not offer a restart, and no update runs in place.
- [ ] Note each result in the progress file's follow-ups.

## 7. Export the metrics report

- [ ] In the Pilot metrics section, or from the Ctrl/Cmd+K menu, choose "Export pilot report" and save the Markdown file.
- [ ] Read the file before you send it. It holds the app version, the OS name, the period, the five metrics and one numbered row per feature. It holds no project, feature, branch, file, model, provider or tool name, and no code or prompt (`docs/pilot-metrics.md`).
- [ ] Send the file by hand. Cancelling the save dialog writes nothing.
