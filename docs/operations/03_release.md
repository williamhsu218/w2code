# Building W2 Code releases

Release assets belong in the [W2 Code repository](https://github.com/williamhsu218/w2code/releases). The desktop updater and CLI installer follow that release source.

## Desktop candidate

From the repository root, use the task for the target platform. For example, `vp run dist:desktop:dmg:arm64` builds a macOS installer. The artifact name starts with `W2-Code`. Confirm the app shows the W2 Code name and icon, launches against an isolated data directory, and pairs with a browser before release.

For a public Windows release, configure the publisher's Azure Artifact Signing Public Trust profile and build with `vp run dist:desktop:win:x64 --signed`. Before uploading, run `Get-AuthenticodeSignature` on the installer and on the installed app and uninstaller on Windows. Each must report `Valid`, show the expected publisher, and have a timestamp. The plain `dist:desktop:win:x64` command builds an unsigned installer for local testing.

### Desktop Beta

Use the same merged commit and `--build-version X.Y.Z-preview.YYYYMMDD.N` on both platforms. Set `T3CODE_DESKTOP_UPDATE_REPOSITORY=williamhsu218/w2code` outside GitHub Actions. Only release trusted builds. PR builds and bundles marked untrusted have no feed.

For an Apple Development test build, pass `--signed` and set `W2CODE_MAC_DEVELOPMENT_IDENTITY` to the signing identity fingerprint from the team keychain. This option applies only to dated Betas and does not notarize them. Verify the app in both the DMG and ZIP with `codesign --verify --deep --strict` and confirm the team. Identify unsigned Windows test packages explicitly in the prerelease title or notes and asset labels.

Stage the DMG, ZIP, NSIS installer, their blockmaps, `preview-mac.yml` and `preview.yml` in a draft prerelease tagged `v<version>`. Keep filenames unchanged. Verify each manifest's version, filenames, sizes and SHA-512 hashes before publishing. Check the public downloads and use an isolated previous Beta with a feed to confirm discovery. Older builds without a feed need a manual installation once.

## Command-line candidate

1. Build the bundled Web client and server with `vp run --filter t3 build`. The server workspace selector is an internal compatibility name.
2. Run `node apps/server/scripts/cli.ts build-exe` with the Node.js version pinned in the root manifest.
3. Build a platform archive with `node scripts/build-cli-archive.ts --platform mac --arch arm64 --version <version> --output-dir <directory>`. Test the `w2code` executable in the extracted tree.
4. Generate release checksums for the exact archives you publish. Installers verify hashes before unpacking.

## Mobile candidates

Build the Expo or Nitro client with its own package identifier. Verify the launcher icon, one-time QR pairing, and the widget or sharing extension in the target build before distribution.
