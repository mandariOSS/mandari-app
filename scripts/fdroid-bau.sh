#!/usr/bin/env bash
# Baut die App so, wie F-Droid sie baut: im Container registry.gitlab.com/fdroid/fdroidserver:buildserver-trixie,
# mit fdroidserver selbst und dem Bauplan aus `node scripts/release.mjs --fdroid`. Nachgebildet ist der Auftrag
# „fdroid build“ aus https://gitlab.com/fdroid/fdroiddata/-/blob/master/.gitlab-ci.yml, der dem Bauserver von F-Droid
# so nah wie möglich kommt: gleiches Abbild, Java 21, Bauverzeichnis /home/vagrant/build/de.mandari.app. Nur so gleichen
# unsere APKs Byte für Byte denen von F-Droid, und F-Droid verteilt sie mit unserer Signatur (Reproducible Builds).
#
# Aufruf im Container (docker run … bash /work/scripts/fdroid-bau.sh …):
#   fdroid-bau.sh <bauplan.yml> <ausgabeordner> <versionCode> [<versionCode> …]
# Ergebnis: <ausgabeordner>/de.mandari.app_<versionCode>.apk, unsigniert.
set -euxo pipefail

bauplan=$1
ausgabe=$2
shift 2

export DEBIAN_FRONTEND=noninteractive
apt-get update
apt-get -qy dist-upgrade

test -n "${fdroidserver:-}" || source /etc/profile.d/bsenv.sh

# Wie im Auftrag von fdroiddata: diese Pakete machen die Umgebung dem Bauserver gleich.
sdkmanager "platform-tools" "build-tools;31.0.0"

# fdroidserver aus git, fester Commit als Vertrauensanker, dann vorspulen (Stand von fdroiddata übernehmen)
rm -rf "$fdroidserver"
git clone --shallow-since=2026-07-13 https://gitlab.com/fdroid/fdroidserver.git "$fdroidserver"
git -C "$fdroidserver" config transfer.fsckObjects true
git -C "$fdroidserver" checkout -B master a35fdfddd9c66823987a410566a6101186e39c84
git -C "$fdroidserver" pull origin master --ff-only
git -C "$home_vagrant/gradlew-fdroid" pull

cd "$home_vagrant"
for d in logs tmp unsigned "$home_vagrant/.android" "$home_vagrant/.gradle" "$home_vagrant/metadata"; do
  mkdir -p "$d"
  chown -R vagrant "$d"
done
export GRADLE_USER_HOME=$home_vagrant/.gradle
cp "$bauplan" "$home_vagrant/metadata/de.mandari.app.yml"

apt-get install -qy sudo openjdk-21-jdk-headless
update-alternatives --set java /usr/lib/jvm/java-21-openjdk-amd64/bin/java
chown -R vagrant "$home_vagrant"

als_vagrant() {
  sudo --preserve-env --user vagrant \
    env PATH="$fdroidserver:$(sudo --user vagrant -i printenv PATH)" \
    env PYTHONPATH="$fdroidserver:$fdroidserver/examples" \
    env PYTHONUNBUFFERED=true \
    env TERM="${TERM:-dumb}" \
    env HOME="$home_vagrant" \
    "$@"
}

# Formatprüfung wie der Auftrag „fdroid rewritemeta“ von fdroiddata: Der Bauplan muss so bleiben, wie fdroidserver ihn
# selbst schreiben würde, sonst wird der Antrag dort rot.
als_vagrant fdroid rewritemeta de.mandari.app
diff -u "$bauplan" "$home_vagrant/metadata/de.mandari.app.yml"

for code in "$@"; do
  # `fdroid build --on-server` braucht sudo für den sudo-Abschnitt und entfernt es danach wieder
  apt-get install -qy sudo
  (unset CI; als_vagrant fdroid build --verbose --test --refresh-scanner --on-server --no-tarball "de.mandari.app:$code")
  cp "tmp/de.mandari.app_$code.apk" "$ausgabe/"
  sha256sum "$ausgabe/de.mandari.app_$code.apk"
  rm -rf "$home_vagrant/build"
done
