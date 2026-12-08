# AUR packaging

This directory contains the `w2code-bin` and `w2code-nightly-bin` package recipes. Both
repackage the x86_64 and ARM64 AppImages from [W2 Code releases](https://github.com/williamhsu218/w2code/releases).

## Publishing

The release script selects the stable or nightly package for the specified tag, updates both
architectures' checksums, builds for the host architecture, and regenerates `.SRCINFO`.

Validate a release on Arch Linux with:

```bash
sudo pacman -Syu --needed base-devel github-cli jq namcap
GH_TOKEN=$(gh auth token) RELEASE_TAG=v0.1.7 \
  packaging/aur/scripts/release.sh
```
