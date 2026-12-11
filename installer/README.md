# Bitty Buddies Installer

A friendly Windows installer for Bitty Buddies. It shows the Bitty Buddies banner, asks before installing,
shows progress, and offers to open Bitty Buddies at the end. The Bitty Buddies setup is built into it, so it works offline
and needs no admin rights.

GitHub builds it for every Bitty Buddies release (see `.github/workflows/release.yml`) and attaches it to the release as
`Bitty-Buddies-Installer.exe`.

## Credit

Based on [Notorious Installer](https://github.com/Anonestly/Notorious-Installer) by Meap, used under the MIT licence
(see `LICENSE`). The window, dialogs and install flow come from it; the Notorious-specific parts (licence keys, game
detection and mod downloads) were replaced with installing Bitty Buddies.
