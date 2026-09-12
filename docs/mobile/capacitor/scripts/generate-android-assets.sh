#!/usr/bin/env bash
# Generates every Android launcher icon and splash size from the two source
# images shipped in docs/mobile/assets/ + public/icons/.
#
# Run from the wrapper project root AFTER `npx cap add android`.
# Requires: npm, and the source PNGs copied into ./resources/
#
#   resources/icon.png    1024x1024, opaque, logo centred with ~10% padding
#   resources/splash.png  2732x2732, logo centred on #053069, safe area 1200x1200
#
# Source files to copy from this repo:
#   public/icons/icon-512.png          -> upscale/redraw to 1024 as resources/icon.png
#   docs/mobile/assets/piusad-logo-hero.png -> build the splash around it
set -euo pipefail

mkdir -p resources
[ -f resources/icon.png ] || { echo "missing resources/icon.png (1024x1024)"; exit 1; }
[ -f resources/splash.png ] || { echo "missing resources/splash.png (2732x2732)"; exit 1; }

npx @capacitor/assets generate \
  --android \
  --iconBackgroundColor '#053069' \
  --iconBackgroundColorDark '#053069' \
  --splashBackgroundColor '#053069' \
  --splashBackgroundColorDark '#04244F'

echo "Generated: mipmap-* launcher icons, adaptive foreground/background, drawable splash sets."
