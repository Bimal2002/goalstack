#!/usr/bin/env bash
# Builds a signed release APK without Android Studio or Gradle (Linux or WSL on Windows).
#   sudo apt install openjdk-17-jdk aapt dalvik-exchange zipalign apksigner curl openssl
#   bash tools/build-apk.sh
# Output: FocusUp-<version>.apk in the project folder.
#   FLAVOR=full (default): includes the reel counter (Accessibility Service). Play Protect blocks installing this
#                          from a file in some countries; install it over USB (adb) or from Google Play.
#   FLAVOR=simple:         leaves the reel counter out. Installs normally from a file; blocks whole apps
#                          using Usage access + "Display over other apps". Same key, so either can update the other.
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT=$(pwd)
WEB=${WEB:-$ROOT/../focusup-app}
MAIN=$ROOT/app/src/main
FLAVOR=${FLAVOR:-full}
B=$ROOT/build/script
VCODE=$(grep '^proofVersionCode=' gradle.properties | cut -d= -f2)
VNAME=$(grep '^proofVersionName=' gradle.properties | cut -d= -f2)

for t in javac aapt dalvik-exchange zipalign apksigner keytool; do
  command -v $t >/dev/null || { echo "Missing $t. Install: sudo apt install openjdk-17-jdk aapt dalvik-exchange zipalign apksigner"; exit 1; }
done

# Android framework classes + resources (API 34) from Maven Central, used as android.jar.
JAR=${ANDROID_JAR:-$ROOT/tools/android-34.jar}
if [ ! -f "$JAR" ]; then
  echo "Downloading Android framework jar (one time, ~140 MB)..."
  curl -fSL -o "$JAR" https://repo1.maven.org/maven2/org/robolectric/android-all/14-robolectric-10818077/android-all-14-robolectric-10818077.jar
fi

# Release key: created once with a random password. BACK UP these two files; you need them for every update.
if [ ! -f keystore.properties ]; then
  PASS=$(openssl rand -base64 24 | tr -dc 'A-Za-z0-9' | head -c 24)
  keytool -genkeypair -keystore focusup-release.jks -storepass "$PASS" -keypass "$PASS" -alias focusup \
    -keyalg RSA -keysize 4096 -validity 10000 -dname "CN=FocusUp" >/dev/null 2>&1
  printf 'storeFile=focusup-release.jks\nstorePassword=%s\nkeyAlias=focusup\nkeyPassword=%s\n' "$PASS" "$PASS" > keystore.properties
  chmod 600 keystore.properties focusup-release.jks
  echo "Created release key: focusup-release.jks + keystore.properties (keep them safe and private)."
fi
prop() { grep "^$1=" keystore.properties | cut -d= -f2-; }

rm -rf "$B" && mkdir -p "$B/gen" "$B/classes" "$B/assets/www"
(cd "$WEB" && cp -r index.html styles.css theme.css app.js theme.js icons.js plan.js sync.js icon.svg vendor models sounds fonts "$B/assets/www/")
# aapt (v1) wants the package name in the manifest; Gradle takes it from build.gradle.kts.
sed 's#<manifest xmlns:android="http://schemas.android.com/apk/res/android">#<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="com.focusup.app">#' \
  "$MAIN/AndroidManifest.xml" > "$B/AndroidManifest.xml"
if [ "$FLAVOR" = simple ]; then sed -i '/A11Y-START/,/A11Y-END/d' "$B/AndroidManifest.xml"; fi

AAPT_ARGS=(-f -M "$B/AndroidManifest.xml" -S "$MAIN/res" -I "$JAR" --min-sdk-version 26 --target-sdk-version 36 --version-code "$VCODE" --version-name "$VNAME")
aapt package "${AAPT_ARGS[@]}" --custom-package com.focusup.app -m -J "$B/gen"
javac -nowarn -Xlint:none --release 8 -encoding UTF-8 -classpath "$JAR" -d "$B/classes" $(find "$MAIN/java" "$B/gen" -name '*.java')
dalvik-exchange --dex --min-sdk-version=26 --output="$B/classes.dex" "$B/classes"
aapt package "${AAPT_ARGS[@]}" -A "$B/assets" -0 arsc -0 wav -F "$B/unaligned.apk"
(cd "$B" && aapt add unaligned.apk classes.dex >/dev/null)
zipalign -f -p 4 "$B/unaligned.apk" "$B/aligned.apk"

OUT=$ROOT/FocusUp-$VNAME.apk
[ "$FLAVOR" = simple ] && OUT=$ROOT/FocusUp-$VNAME-simple.apk
apksigner sign --ks "$(prop storeFile)" --ks-pass "pass:$(prop storePassword)" --key-pass "pass:$(prop keyPassword)" \
  --ks-key-alias "$(prop keyAlias)" --v1-signing-enabled false --v2-signing-enabled true --v3-signing-enabled true \
  --out "$OUT" "$B/aligned.apk"
apksigner verify "$OUT"
echo "Built $OUT (version $VNAME, code $VCODE)"
