#!/usr/bin/env bash
# Android kabuğunu derler ve prebuilt/ klasörünü yeniler. İmzalama burada yapılmaz;
# scripts/build-apk.mjs prebuilt/ içeriğini alıp www/ ile birlikte mevcut anahtarla imzalar.
#
# Gerekenler: JDK 17+, aapt2 ve dx (Ubuntu: apt install aapt dalvik-exchange)
# ile Android platform sınıfları:
#   ANDROID_JAR=/yol/android.jar bash android-shell/build.sh
# ANDROID_JAR olarak SDK'daki platforms/android-34 veya üstü android.jar kullanılabilir.
set -euo pipefail
cd "$(dirname "$0")"
: "${ANDROID_JAR:?ANDROID_JAR ayarlanmalı (platforms/android-34/android.jar veya üstü)}"
# Eski aapt2 sürümleri yeni platformun kaynak tablosunu okuyamaz; kaynaklar için ayrı jar verilebilir.
RES_JAR="${RES_JAR:-$ANDROID_JAR}"
DX="${DX:-$(command -v dalvik-exchange || command -v dx)}"
OUT="$(mktemp -d)"
trap 'rm -rf "$OUT"' EXIT

aapt2 compile --dir res -o "$OUT/res.zip"
aapt2 link -I "$RES_JAR" --manifest AndroidManifest.xml --java "$OUT/gen" \
  --min-sdk-version 24 --target-sdk-version 36 --version-code 1 --version-name 000.000.0000 \
  -o "$OUT/base.apk" "$OUT/res.zip"

mkdir -p "$OUT/classes"
javac -nowarn -Xlint:-options -encoding UTF-8 --release 8 -classpath "$ANDROID_JAR" \
  -d "$OUT/classes" $(find src "$OUT/gen" -name '*.java')
"$DX" --dex --min-sdk-version=24 --output="$OUT/classes.dex" "$OUT/classes"

rm -rf prebuilt
mkdir -p prebuilt
unzip -q "$OUT/base.apk" -d prebuilt
cp "$OUT/classes.dex" prebuilt/classes.dex
find prebuilt -type f | sort
