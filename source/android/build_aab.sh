#!/bin/bash
# Builds the Google Play bundle (build-aab/OmasMahjong.aab) without Gradle: aapt2 (proto format) +
# javac + d8 + bundletool + jarsigner. Same game, manifest and Java as the APK from build.sh, but
# built against Android 16 (API 36), which Google Play requires for new apps and updates.
#
#   bash android/build_aab.sh              signed with the upload key in android/keystore/upload.jks
#   UNSIGNED=1 bash android/build_aab.sh   only checks that the bundle builds (cannot go to Play)
#
# Needs an Android SDK with platform android-36 and build-tools 36.x: GitHub's ubuntu runners have it
# in $ANDROID_HOME (workflow "AAB", tools/aab.yml). bundletool is fetched once from GitHub.
# The upload key is NOT the key of the sideloaded APK unless Dennis chooses so in the Play Console
# (see source/analysis/play-store/README.md). It is never committed.
set -e
cd "$(dirname "$0")"
SDK=${ANDROID_SDK:-${ANDROID_HOME:-$HOME/sdk/android}}
BT=$SDK/build-tools/${BUILD_TOOLS:-36.0.0}
JAR=$SDK/platforms/android-36/android.jar
[ -x "$BT/aapt2" ] && [ -f "$JAR" ] || { echo "need build-tools ${BUILD_TOOLS:-36.0.0} and platform android-36 in $SDK"; exit 2; }

BUNDLETOOL_VERSION=1.18.1
BUNDLETOOL_SHA256=675786493983787ffa11550bdb7c0715679a44e1643f3ff980a529e9c822595c
BUNDLETOOL=$HOME/sdk/bundletool-$BUNDLETOOL_VERSION.jar
if [ ! -f "$BUNDLETOOL" ]; then
  mkdir -p "$(dirname "$BUNDLETOOL")"
  curl -fsSL --retry 3 -o "$BUNDLETOOL.tmp" \
    "https://github.com/google/bundletool/releases/download/$BUNDLETOOL_VERSION/bundletool-all-$BUNDLETOOL_VERSION.jar"
  echo "$BUNDLETOOL_SHA256  $BUNDLETOOL.tmp" | sha256sum -c --quiet -
  mv "$BUNDLETOOL.tmp" "$BUNDLETOOL"
fi

OUT=build-aab
rm -rf $OUT && mkdir -p $OUT/assets $OUT/gen $OUT/classes $OUT/dex $OUT/module/manifest $OUT/module/dex
cp -r ../www $OUT/assets/www

# resources and manifest in protobuf format (what a bundle holds instead of binary XML)
$BT/aapt2 compile --dir res -o $OUT/res.zip
$BT/aapt2 link --proto-format -I $JAR --manifest AndroidManifest.xml \
  --min-sdk-version 24 --target-sdk-version 36 \
  -A $OUT/assets --java $OUT/gen -o $OUT/proto.apk $OUT/res.zip

javac -nowarn --release 11 -classpath $JAR -d $OUT/classes $OUT/gen/nl/oma/mahjong/R.java src/nl/oma/mahjong/*.java 2>&1 | grep -v "^warning\|^Note" || true
$BT/d8 --release --min-api 24 --lib $JAR --output $OUT/dex $(find $OUT/classes -name '*.class')

# the base module: manifest/, dex/, res/, assets/, resources.pb
(cd $OUT/module && unzip -q ../proto.apk)
mv $OUT/module/AndroidManifest.xml $OUT/module/manifest/AndroidManifest.xml
cp $OUT/dex/classes.dex $OUT/module/dex/classes.dex
(cd $OUT/module && zip -q -r -D ../base.zip .)

java -jar "$BUNDLETOOL" build-bundle --modules=$OUT/base.zip --output=$OUT/OmasMahjong.aab
java -jar "$BUNDLETOOL" validate --bundle=$OUT/OmasMahjong.aab > /dev/null

if [ -n "$UNSIGNED" ]; then echo "BUNDLE OK (unsigned): $OUT/OmasMahjong.aab"; exit 0; fi
KS=${UPLOAD_KEYSTORE:-keystore/upload.jks}
[ -f "$KS" ] && [ -f keystore/upload-password.txt ] || { echo "no upload key in android/keystore/ (upload.jks + upload-password.txt)"; exit 3; }
PASS=$(cat keystore/upload-password.txt)
jarsigner -keystore "$KS" -storepass "$PASS" -keypass "$PASS" -sigalg SHA256withRSA -digestalg SHA-256 \
  $OUT/OmasMahjong.aab ${UPLOAD_ALIAS:-upload} > /dev/null
jarsigner -verify $OUT/OmasMahjong.aab | grep -q "jar verified" || { echo "signature check failed"; exit 4; }
echo "BUNDLE OK: $OUT/OmasMahjong.aab (targetSdk 36, $(grep -o 'android:versionName="[^"]*"' AndroidManifest.xml))"
