#!/usr/bin/env bash
# Google Cloud Shell. GitHub Actions'ın "Google Play paketi (AAB)" iş akışından indirilen paketi
# Play yükleme anahtarıyla imzalar. Kullanım:  bash sign-aab.sh Vardiya112-3.9.7-30907.aab
#
# Anahtar ilk çalıştırmada ~/.vardiya112-play-yukleme/yukleme.p12 olarak oluşturulur ve sonraki
# paketler hep onunla imzalanır. Bu klasörü silme, bir kopyasını indirip sakla. Kaybolursa Play Console'da
# yükleme anahtarını sıfırlatmak gerekir (Kurulum > Uygulama imzalama).
set -euo pipefail
umask 077
aab=${1:?'Kullanım: bash sign-aab.sh <indirilen>.aab'}
[[ -f "$aab" && "$aab" == *.aab ]] || { echo "Paket bulunamadı: $aab"; exit 1; }
unzip -l "$aab" | grep -q 'base/manifest/AndroidManifest.xml' || { echo 'Bu bir AAB paketi değil.'; exit 1; }

dir="$HOME/.vardiya112-play-yukleme"
ks="$dir/yukleme.p12"
alias=yukleme
mkdir -p "$dir"
if [[ ! -f "$ks" ]]; then
  echo "Yükleme anahtarı yok, yenisi oluşturulacak: $ks"
  read -rsp 'Anahtar için bir parola belirle (en az 6 karakter) > ' pass; echo
  read -rsp 'Parolayı tekrar yaz > ' again; echo
  [[ "$pass" == "$again" ]] || { echo 'Parolalar aynı değil.'; exit 1; }
  keytool -genkeypair -keystore "$ks" -storetype PKCS12 -storepass "$pass" -alias "$alias" \
    -keyalg RSA -keysize 2048 -validity 10000 -dname 'CN=Vardiya 112' >/dev/null
  echo 'Anahtar oluşturuldu. Parolayı unutma, sonraki paketlerde de sorulacak.'
else
  read -rsp 'Yükleme anahtarının parolası > ' pass; echo
fi

out="${aab%.aab}-imzali.aab"
cp "$aab" "$out"
jarsigner -keystore "$ks" -storetype PKCS12 -storepass "$pass" \
  -sigalg SHA256withRSA -digestalg SHA-256 "$out" "$alias" >/dev/null
jarsigner -verify "$out" | grep -q 'jar verified' || { echo 'İmza doğrulanamadı.'; rm -f "$out"; exit 1; }
echo "İmzalı paket: $out"
echo 'Yükleme anahtarının SHA-256 parmak izi:'
keytool -list -v -keystore "$ks" -storetype PKCS12 -storepass "$pass" -alias "$alias" | grep -m1 'SHA256:'
echo "Sonra: Cloud Shell'de dosyayı indir (⋮ > İndir), Play Console > Test > Kapalı test > Yeni sürüm'e yükle."
