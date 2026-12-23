#!/usr/bin/env bash
# Installs the APK on the running emulator and checks that the UI really renders.
set -euo pipefail
apk="$1"
adb install "$apk"
adb logcat -c
adb shell am start -W -n dz.mizaniyati.app/.MainActivity
for _ in $(seq 1 12); do
  sleep 5
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 || continue
  texts=$(adb shell cat /sdcard/ui.xml | grep -oE 'text="[^"]+"' | head -25 | tr '\n' ' ' || true)
  if adb shell pidof dz.mizaniyati.app >/dev/null && grep -q 'ميزانيتي' <<<"$texts"; then
    echo "::notice title=Smoke test::$texts"
    exit 0
  fi
done
errors=$(adb logcat -d | grep -E 'Capacitor|AndroidRuntime|chromium' | tail -30 | tr '\n' '|' || true)
echo "::error title=Smoke test::UI did not render. Seen: ${texts:-nothing}. Log: ${errors}"
exit 1
