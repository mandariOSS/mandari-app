#!/usr/bin/env bash
# Rauchtest: installiert die gebaute APK im laufenden Emulator, startet die App und prüft, dass sie nach 30 Sekunden
# noch läuft, nicht abgestürzt ist und etwas anzeigt. Bildschirmfoto, Oberfläche und Log landen im Ergebnisordner.
#
#   rauchtest.sh <apk> <ergebnisordner>
set -euxo pipefail

apk=$1
ergebnis=$2
paket=de.mandari.app
mkdir -p "$ergebnis"

adb install -r "$apk"
adb logcat -c
adb shell monkey -p "$paket" -c android.intent.category.LAUNCHER 1
sleep 30

adb exec-out screencap -p > "$ergebnis/start.png"
adb logcat -d > "$ergebnis/logcat.txt"
adb logcat -d -b crash > "$ergebnis/absturz.txt" || true
adb shell uiautomator dump /sdcard/ansicht.xml
adb pull /sdcard/ansicht.xml "$ergebnis/ansicht.xml"

fehler=0
if ! adb shell pidof "$paket"; then
  echo "::error title=Rauchtest::Die App läuft 30 Sekunden nach dem Start nicht mehr."
  fehler=1
fi
if grep -q "$paket" "$ergebnis/absturz.txt"; then
  echo "::error title=Rauchtest::Die App ist abgestürzt (absturz.txt im Artefakt rauchtest)."
  cat "$ergebnis/absturz.txt"
  fehler=1
fi
if ! grep -q "package=\"$paket\"" "$ergebnis/ansicht.xml"; then
  echo "::error title=Rauchtest::Im Vordergrund ist nicht die App zu sehen."
  fehler=1
fi
exit "$fehler"
