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

# Meldungen anderer Apps („Pixel Launcher isn't responding“) nicht über die App legen: Der Emulator der CI ist langsam
adb shell settings put global hide_error_dialogs 1 || true
adb install -r "$apk"
adb logcat -c
adb shell monkey -p "$paket" -c android.intent.category.LAUNCHER 1
sleep 30

ansicht() {
  adb shell uiautomator dump /sdcard/ansicht.xml
  adb pull /sdcard/ansicht.xml "$ergebnis/ansicht.xml"
}
ansicht
# Liegt doch eine solche Meldung über der App: „Warten“ antippen und noch einmal ansehen
for _ in 1 2 3; do
  grep -q "package=\"$paket\"" "$ergebnis/ansicht.xml" && break
  warten=$(grep -o 'text="Wait"[^>]*bounds="\[[0-9]*,[0-9]*\]\[[0-9]*,[0-9]*\]"' "$ergebnis/ansicht.xml" |
    sed -E 's/.*bounds="\[([0-9]+),([0-9]+)\]\[([0-9]+),([0-9]+)\]".*/\1 \2 \3 \4/') || break
  read -r x1 y1 x2 y2 <<< "$warten"
  adb shell input tap $(((x1 + x2) / 2)) $(((y1 + y2) / 2))
  sleep 5
  ansicht
done

adb exec-out screencap -p > "$ergebnis/start.png"
adb logcat -d > "$ergebnis/logcat.txt"
adb logcat -d -b crash > "$ergebnis/absturz.txt" || true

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
