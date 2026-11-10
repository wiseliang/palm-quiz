#!/usr/bin/env bash
set -euo pipefail
PROJECT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
BUILD_CACHE="${PALM_BUILD_CACHE:-/home/codex/.cache/palm-quiz-build}"
SIGNING_DIR="${PALM_SIGNING_DIR:-/home/codex/.local/share/palm-quiz-signing}"
BUILD_DIR="$PROJECT_DIR/android/build"
OUTPUT_DIR="${PALM_OUTPUT_DIR:-/home/codex/workspace/projects/default/outbox}"
APP_VERSION="$(node -e 'process.stdout.write(require(process.argv[1]).version)' "$PROJECT_DIR/package.json")"
ANDROID_JAR="$(find "$BUILD_CACHE/platform" -name android.jar -print -quit)"
if [ -z "$ANDROID_JAR" ]; then echo '缺少 Android SDK platform android.jar'; exit 1; fi
mkdir -p "$BUILD_DIR/classes" "$BUILD_DIR/dex" "$SIGNING_DIR"
chmod 700 "$SIGNING_DIR"
if [ ! -e "$SIGNING_DIR/password" ]; then openssl rand -hex 24 > "$SIGNING_DIR/password"; chmod 600 "$SIGNING_DIR/password"; fi
export PALM_KEYSTORE_PASSWORD="$(cat "$SIGNING_DIR/password")"
if [ ! -e "$SIGNING_DIR/release.jks" ]; then
 keytool -genkeypair -keystore "$SIGNING_DIR/release.jks" -storepass:env PALM_KEYSTORE_PASSWORD -keypass:env PALM_KEYSTORE_PASSWORD -alias palm-quiz -keyalg RSA -keysize 3072 -validity 10000 -dname 'CN=Palm Quiz,OU=Private Apps,O=Palm,L=Shanghai,C=CN'
 chmod 600 "$SIGNING_DIR/release.jks"
fi
rm -rf -- "$PROJECT_DIR/android/app/src/main/assets/release"
tar -C "$PROJECT_DIR/web" --exclude='./release' -cf - . | tar -C "$PROJECT_DIR/android/app/src/main/assets" -xf -
"$BUILD_CACHE/aapt2/aapt2" compile --dir "$PROJECT_DIR/android/app/src/main/res" -o "$BUILD_DIR/compiled-res.zip"
"$BUILD_CACHE/aapt2/aapt2" link -o "$BUILD_DIR/resources.apk" --manifest "$PROJECT_DIR/android/app/src/main/AndroidManifest.xml" -I "$ANDROID_JAR" -A "$PROJECT_DIR/android/app/src/main/assets" "$BUILD_DIR/compiled-res.zip"
javac -encoding UTF-8 -source 8 -target 8 -classpath "$ANDROID_JAR" -d "$BUILD_DIR/classes" "$PROJECT_DIR/android/app/src/main/java/cloud/wiseliang/palmquiz/MainActivity.java"
jar cf "$BUILD_DIR/classes.jar" -C "$BUILD_DIR/classes" .
java -Xmx512m -cp "$BUILD_CACHE/r8.jar" com.android.tools.r8.D8 --min-api 26 --lib "$ANDROID_JAR" --output "$BUILD_DIR/dex" "$BUILD_DIR/classes.jar"
cp "$BUILD_DIR/resources.apk" "$BUILD_DIR/unsigned.apk"
(cd "$BUILD_DIR/dex" && zip -q -u "$BUILD_DIR/unsigned.apk" classes.dex)
zipalign -f 4 "$BUILD_DIR/unsigned.apk" "$BUILD_DIR/aligned.apk"
apksigner sign --ks "$SIGNING_DIR/release.jks" --ks-key-alias palm-quiz --ks-pass env:PALM_KEYSTORE_PASSWORD --key-pass env:PALM_KEYSTORE_PASSWORD --out "$BUILD_DIR/palm-quiz.apk" "$BUILD_DIR/aligned.apk"
apksigner verify --verbose "$BUILD_DIR/palm-quiz.apk"
mkdir -p "$OUTPUT_DIR"
cp "$BUILD_DIR/palm-quiz.apk" "$OUTPUT_DIR/掌心刷题_v${APP_VERSION}.apk"
echo "安装包已生成：掌心刷题_v${APP_VERSION}.apk"

if [ "${PALM_PUBLISH_RELEASE:-1}" = "1" ]; then
 node "$PROJECT_DIR/scripts/publish-apk.mjs" "$OUTPUT_DIR/掌心刷题_v${APP_VERSION}.apk"
fi
