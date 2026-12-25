#!/usr/bin/env bash
# Google Cloud Shell. Yayındaki uygulama sürümünü https://vardiya112.web.app adresine koyar.
# --apk: Android uygulamasını da aynı sürümden hazırlar, /Vardiya112.apk adresine koyar ve ~/Vardiya112.apk olarak saklar.
set -euo pipefail
umask 077
dir=$(mktemp -d /tmp/vardiya112-web.XXXXXX)
trap 'rm -rf "$dir"' EXIT
git clone --quiet --depth 200 --branch main https://github.com/tufanuysl/Vardiya112-React.git "$dir/src"
node "$dir/src/scripts/publish-web.mjs" "$dir" "$@"
