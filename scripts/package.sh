#!/bin/sh
# Builds dist/oneclickyt-<version>.zip for the Chrome Web Store from the committed files.
set -eu
cd "$(dirname "$0")/.."
version=$(python3 -c "import json; print(json.load(open('manifest.json'))['version'])")
mkdir -p dist
out="dist/oneclickyt-$version.zip"
rm -f "$out"
git archive --format=zip -o "$out" HEAD manifest.json popup.html library.html mic.html scripts styles assets
# The packaging script itself isn't part of the extension.
zip -q -d "$out" scripts/package.sh >/dev/null
echo "$out ($(du -h "$out" | cut -f1 | tr -d ' '))"
