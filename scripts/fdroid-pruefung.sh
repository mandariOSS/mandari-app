#!/usr/bin/env bash
# Prüft den F-Droid-Bauplan mit denselben Prüfungen wie die Pipeline von fdroiddata
# (https://gitlab.com/fdroid/fdroiddata/-/blob/master/.gitlab-ci.yml), bevor er dort ankommt: fdroid lint, fdroid
# rewritemeta (Format), Schema, Git-Weiterleitungen und zu einem Tag fdroid checkupdates. So fällt ein Fehler in unserer
# CI auf und nicht erst in einer halbstündigen Pipeline bei GitLab.
#
# Dazu der Abgleich mit dem Bauplan in fdroiddata: Für jede neue Version kopiert F-Droid unseren letzten Bauabschnitt
# von dort und ändert nur Version und Commit. Ändert sich bei uns der Bau (NDK, scanignore, Bauschritte), baut F-Droid
# also mit dem alten Plan weiter, bis ein Merge Request in fdroiddata den neuen übernimmt.
#
# Aufruf im Container debian:trixie-slim (docker run … bash /work/scripts/fdroid-pruefung.sh …):
#   fdroid-pruefung.sh <bauplan.yml> <ergebnisordner> [--checkupdates]
# Rückgabewert ≠ 0, wenn eine Prüfung fehlschlägt. <ergebnisordner>/abweichung.diff entsteht, wenn der Bauplan in
# fdroiddata anders aussieht als unserer (nur ein Hinweis: den neuen Plan muss jemand dort einreichen).
set -euxo pipefail

bauplan=$(realpath "$1")
mkdir -p "$2"
ergebnis=$(realpath "$2")
checkupdates=${3:-}

export DEBIAN_FRONTEND=noninteractive
apt-get -q update
apt-get -qy install --no-install-recommends fdroidserver git ca-certificates python3-venv

# fdroidserver wie in der Pipeline von fdroiddata: fester Commit als Vertrauensanker, dann vorspulen
fdroidserver=/opt/fdroidserver
git clone --shallow-since=2026-07-13 https://gitlab.com/fdroid/fdroidserver.git "$fdroidserver"
git -C "$fdroidserver" config transfer.fsckObjects true
git -C "$fdroidserver" checkout -B master a35fdfddd9c66823987a410566a6101186e39c84
git -C "$fdroidserver" pull origin master --ff-only
export PATH="$fdroidserver:$PATH" PYTHONPATH="$fdroidserver:$fdroidserver/examples" PYTHONUNBUFFERED=true
export serverwebroot=/tmp

# fdroiddata ohne die Pläne der anderen Apps: Konfiguration, Schema, Werkzeuge und unser bisheriger Plan
daten=/opt/fdroiddata
git clone --depth 1 --filter=blob:none --sparse https://gitlab.com/fdroid/fdroiddata.git "$daten"
git -C "$daten" sparse-checkout set --no-cone '/*.yml' '/config/' '/schemas/' '/tools/' '/srclibs/' \
  '/metadata/de.mandari.app.yml'
cd "$daten"
chmod 0600 config.yml config/*.yml || true  # nur gegen Warnungen
plan=metadata/de.mandari.app.yml
if [ -f "$plan" ]; then cp "$plan" "$ergebnis/fdroiddata.yml"; fi
mkdir -p metadata
cp "$bauplan" "$plan"

fdroid lint de.mandari.app

fdroid rewritemeta de.mandari.app
diff -u "$bauplan" "$plan"

tools/rewrite-git-redirects.py de.mandari.app
diff -u "$bauplan" "$plan"

python3 -m venv /opt/schema
/opt/schema/bin/pip install -q check-jsonschema
/opt/schema/bin/check-jsonschema --schemafile schemas/metadata.json "$plan"

if [ "$checkupdates" = --checkupdates ]; then
  # Zum Tag muss F-Droid genau die Version finden, die im Plan steht; sonst schriebe es den Plan um.
  # checkupdates läuft nur in einem fdroiddata ohne offene Änderungen: den Bericht von rewrite-git-redirects
  # (codequality.json, nur für GitLab) löschen und unseren Plan in dieser Wegwerf-Kopie vorläufig committen
  rm -f "$daten/codequality.json"
  git -C "$daten" status --porcelain
  git -C "$daten" add --sparse -A
  # Steht unser Plan dort schon genau so, gibt es nichts zu committen
  git -C "$daten" diff --cached --quiet ||
    git -C "$daten" -c user.name=mandari-ci -c user.email=ci@example.invalid commit -q -m "Probe de.mandari.app"
  git -C "$daten" status --porcelain
  fdroid checkupdates --auto -v de.mandari.app
  diff -u "$bauplan" "$plan"
fi

if [ -f "$ergebnis/fdroiddata.yml" ]; then
  python3 - "$bauplan" "$ergebnis/fdroiddata.yml" "$ergebnis/abweichung.diff" <<'PYTHON'
import difflib, io, sys
from ruamel.yaml import YAML

yaml = YAML(typ='safe')
eigen, dort = (yaml.load(open(p, encoding='utf-8')) for p in sys.argv[1:3])
NUR_JE_VERSION = {'versionName', 'versionCode', 'commit'}

def ohne_version(plan, anzahl):
    """Bauplan ohne das, was F-Droid je Version selbst einsetzt; von den Bauabschnitten nur die letzten."""
    app = {k: v for k, v in plan.items() if k not in ('Builds', 'CurrentVersion', 'CurrentVersionCode')}
    app['Builds'] = [{k: v for k, v in b.items() if k not in NUR_JE_VERSION} for b in plan.get('Builds', [])[-anzahl:]]
    text = io.StringIO()
    YAML().dump(app, text)
    return text.getvalue().splitlines(keepends=True)

anzahl = len(eigen['Builds'])
unterschied = ''.join(difflib.unified_diff(ohne_version(dort, anzahl), ohne_version(eigen, anzahl), 'fdroiddata', 'unser Bauplan'))
if unterschied:
    open(sys.argv[3], 'w', encoding='utf-8').write(unterschied)
    print(unterschied)
PYTHON
else
  echo "Noch kein Bauplan in fdroiddata, kein Abgleich."
fi
