# Releasing SDD Harness

How a build becomes installers on GitHub (D74, `.github/workflows/release.yml`). Pilot builds are unsigned until the user has the signing accounts. Signing turns on by adding secrets, with no code change.

## What the workflow makes

- Windows: an NSIS installer, x64 (`SDD Harness-<version>-x64.exe`).
- macOS: a disk image and a zip, for arm64 and x64.
- Linux: an AppImage and a deb, x64.
- `SHA256SUMS.txt`: one checksum line per installer.
- The update files that installed apps read to check for a new version (D75): `latest.yml` (Windows), `latest-mac.yml` and the macOS zips, `latest-linux.yml`, and a `.blockmap` for each installer. They are on the release, but `SHA256SUMS.txt` does not list them: it lists installers only.
- Release notes with a "Signing" section saying which builds are signed.

GitHub turns the spaces in file names into dots when it stores them, so the files on the release are named like `SDD.Harness-0.1.0-x64.exe`. `SHA256SUMS.txt` lists those names.

## Cutting a release

1. Bump `version` in `package.json` on `main` (through a pull request, like any change). The tag must match it exactly.
2. Create the tag `v<version>` on that commit and push it:

   ```sh
   git tag v0.1.0
   git push origin v0.1.0
   ```

3. The Release workflow starts on the tag. It first checks that the tag is `v` plus the `package.json` version. A tag with a suffix, such as `v0.1.0-rc1`, stops the run before any build. Otherwise the three OS jobs build, and when all three succeed, the last job adds `SHA256SUMS.txt` to the draft and sets the signing lines in its notes.
4. Open the draft under Releases on GitHub. Check that it has the five installer kinds, the update files (`latest*.yml` and the `.blockmap` files), `SHA256SUMS.txt`, and the signing lines in its notes that match the secrets you expect.
5. Publish the draft by hand. The workflow never publishes it. An installed app sees only a published, non-prerelease release (D75): until you publish, no app is offered the new version, and publishing is the moment every installed app can see it.

If a build fails, fix the cause and delete the tag and any draft it made (`git push --delete origin v0.1.0`, then delete the draft on GitHub), then push the tag again.

## Dry run

A dry run builds all three OSes without making a release. It is the check to run before the first tag and after a change to the build.

1. On GitHub, open Actions, then Release, then Run workflow. Choose the branch and leave `dry_run` on (the default).
2. When the run finishes, download the artifacts: `installers-windows`, `installers-macos`, `installers-linux` (the installers and, for the update check, their `latest*.yml` and `.blockmap` files), `signing-*` (each OS's signing state) and `release-dry-run` (`SHA256SUMS.txt` and the release notes). The `SHA256SUMS.txt` in `release-dry-run` lists installers only.

A dry run needs no tag.

## Signing secrets

Add each secret under the repository's Settings, Secrets and variables, Actions. The workflow reads only whether a secret is set and never prints its value. A secret that is empty counts as not set. The build steps remove any empty signing variable before electron-builder runs, because electron-builder reads a `CSC_LINK` that is defined but empty as a file path and fails.

| Secret                 | Used for                                                                                                                       |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `CSC_LINK`             | macOS: the Developer ID Application certificate, as electron-builder reads it (base64 of the `.p12`). Turns macOS signing on.  |
| `CSC_KEY_PASSWORD`     | macOS: the password of that certificate.                                                                                       |
| `APPLE_API_KEY`        | macOS notarization: the text of the App Store Connect `.p8` key. The workflow writes it to a file in the runner's temp folder. |
| `APPLE_API_KEY_ID`     | macOS notarization: the key's ID.                                                                                              |
| `APPLE_API_ISSUER`     | macOS notarization: the issuer ID of the App Store Connect account.                                                            |
| `WIN_CSC_LINK`         | Windows: the code-signing certificate, as electron-builder reads it. Turns Windows signing on.                                 |
| `WIN_CSC_KEY_PASSWORD` | Windows: the password of that certificate.                                                                                     |

- macOS is "signed and notarized" only with `CSC_LINK` and all three Apple values. With `CSC_LINK` alone it is "signed, not notarized". Without `CSC_LINK` it is unsigned, and the build does not fail.
- Windows is "signed" with `WIN_CSC_LINK`, and unsigned without it.
- Linux is always unsigned. Its checksum is the check.

The signing lines in the release notes follow these rules, so a release after the secrets are added says so without a code change. Secrets are never put in the release notes, a log that is printed, or a file the workflow uploads.

## Opening an unsigned build

The installers are unsigned until the accounts exist, so each OS warns the first time.

- **Windows (SmartScreen):** the window "Windows protected your PC" appears. Choose **More info**, then **Run anyway**.
- **macOS (Gatekeeper):** a Control-click (right-click) on the app in Applications, then **Open**, then **Open** again. On newer macOS, if that does not offer the choice, try to open the app, then go to System Settings, Privacy and Security, and choose **Open Anyway**. A disk image that was downloaded can carry a quarantine flag that blocks the app; clear it with `xattr -dr com.apple.quarantine "/Applications/SDD Harness.app"` after copying the app over.
- **Linux:** the AppImage needs to be made executable first: `chmod +x SDD.Harness-<version>-x64.AppImage`, then run it. For the deb, install with `sudo apt install ./SDD.Harness-<version>-x64.deb`.

## Checking SHA256SUMS.txt

Download `SHA256SUMS.txt` with the installers into one folder, then check each file against it.

- Linux, or macOS with `sha256sum` (or `shasum -a 256` on macOS): `sha256sum -c SHA256SUMS.txt`. Each installer must print `OK`.
- Windows, PowerShell: `Get-FileHash -Algorithm SHA256 .\SDD.Harness-<version>-x64.exe` and compare the hash with the line for that file.

A file that prints `FAILED`, or whose hash differs, was changed after the build: do not run it, and ask for the release again.

## Auto-update

An installed app checks the published releases of this repository at start (10 seconds after it opens), every 6 hours, and on demand from the Ctrl/Cmd+K menu (D75). It needs no token.

- **Windows and the Linux AppImage** download the update in the background and offer "Restart to update". The update also installs on quit.
- **Unsigned macOS and the deb** (and any other Linux install) say that a version is available and open its release page. They are not updated in place: an unsigned macOS app cannot be, and a deb would need a password prompt.
- **Signed macOS** updates in place once the macOS signing secrets are set. The app reads its own signature when it starts, so no code change is needed; until then it says "available".

What this means for a release: the draft is invisible to installed apps until you publish it, and the update files (`latest*.yml` and the `.blockmap` files) must be on the release for an app to find the update. The checks of the first real update, from one published release to the next, are in `docs/pilot-checklist.md`.
