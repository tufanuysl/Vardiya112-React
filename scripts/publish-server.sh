#!/usr/bin/env bash
# Google Cloud Shell. Telefon uygulamasının sunucusunu (Cloud Run "vardiya112", europe-west1) main'den yeniden kurar.
# Hizmetin mevcut ayarları ve ortam değişkenleri korunur. Nabız anketinin PULSE_SALT değeri yoksa bir kez rastgele
# üretilip eklenir; varsa değiştirilmez (değişirse aynı ay içinde ikinci oy engeli sıfırlanır).
# Firestore kuralları ayrıca scripts/publish-spark.sh ile yayınlanır.
set -euo pipefail
umask 077
project=${PROJECT:-vardiya112}
region=europe-west1
service=vardiya112
expected_number=695298772500   # MainActivity.java APP_HOST: vardiya112-695298772500.europe-west1.run.app

number=$(gcloud projects describe "$project" --format='value(projectNumber)')
if [[ "$number" != "$expected_number" ]]; then
  echo "Telefon sunucusu $expected_number numaralı projede, $project projesinin numarası $number."
  echo "Doğru proje adıyla yeniden çalıştırın: PROJECT=proje-adi bash scripts/publish-server.sh"
  exit 1
fi

dir=$(mktemp -d "$HOME/vardiya112-server.XXXXXX")
echo "Çalışma dizini $dir"
cd "$dir"
gcloud run services describe "$service" --project "$project" --region "$region" --format=json > service.json
old_revision=$(jq -er '.status.latestReadyRevisionName' service.json)
url=$(jq -er '.status.url' service.json)
has_salt=$(jq -r '[.spec.template.spec.containers[0].env // [] | .[].name] | index("PULSE_SALT") != null' service.json)

git clone --quiet --depth 1 --branch main https://github.com/tufanuysl/Vardiya112-React.git src
commit=$(git -C src rev-parse --short HEAD)

echo "Proje $project • hizmet $service • şu anki sürüm $old_revision"
echo "Kurulacak kod: main $commit"
[[ "$has_salt" == true ]] && echo 'PULSE_SALT zaten tanımlı, değiştirilmeyecek.' || echo 'PULSE_SALT yok, rastgele bir değer eklenecek.'
read -rp 'Sunucuyu yeniden kurmak için YAYINLA yazın > ' answer
[[ "$answer" == YAYINLA ]] || { echo 'İptal edildi.'; exit 1; }

extra=()
if [[ "$has_salt" != true ]]; then
  extra+=(--update-env-vars "PULSE_SALT=$(openssl rand -hex 32)")
fi
gcloud run deploy "$service" --source src --project "$project" --region "$region" --quiet "${extra[@]}"

new_revision=$(gcloud run services describe "$service" --project "$project" --region "$region" --format='value(status.latestReadyRevisionName)')
echo "Yeni sürüm $new_revision"
if curl --fail -sS "$url/api/health" > health.json; then
  echo "Sağlık denetimi: $(jq -c '{ok, environment}' health.json 2>/dev/null || cat health.json)"
else
  echo 'Sağlık denetimi yanıt vermedi.'
fi
echo "Geri almak gerekirse:"
echo "  gcloud run services update-traffic $service --project $project --region $region --to-revisions=$old_revision=100"
