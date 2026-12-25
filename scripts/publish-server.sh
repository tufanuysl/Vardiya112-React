#!/usr/bin/env bash
# Google Cloud Shell. Sunucuyu (Cloud Run "vardiya112", europe-west1) vardiya112 projesinde main'den kurar.
#
# İlk çalıştırmada hizmet vardiya112'de yoksa ayarlarını eski sunucudan (intrepid-league-2bcxw) alır:
# ortam değişkenleri ekrana yazılmadan dosyayla taşınır, Secret Manager'daki gizli değerler yeni projeye
# kopyalanır, bellek, işlemci ve zaman aşımı aynı kalır. Eski sunucuya dokunulmaz.
# Sonraki çalıştırmalarda yalnız kod yenilenir, ayarlar korunur.
# Nabız anketinin PULSE_SALT değeri yoksa bir kez rastgele üretilir; varsa değiştirilmez.
# Firestore kuralları ayrıca scripts/publish-spark.sh ile yayınlanır.
set -euo pipefail
umask 077
project=${PROJECT:-vardiya112}
expected_number=210334845324          # src/config/deployment.ts SERVER_API_HOST
old_project=${OLD_PROJECT:-intrepid-league-2bcxw}
old_number=695298772500               # eski telefon sunucusu (PHONE_API_HOST)
region=europe-west1
service=vardiya112
# TARGET=old: yeni kodu eski sunucuya (intrepid-league-2bcxw) kurar; ayarlarına dokunmaz.
target=${TARGET:-new}
if [[ "$target" == old ]]; then
  project=$old_project
  expected_number=$old_number
fi
expected_url="https://$service-$expected_number.$region.run.app"

number=$(gcloud projects describe "$project" --format='value(projectNumber)')
if [[ "$number" != "$expected_number" ]]; then
  echo "Sunucu $expected_number numaralı projeye kurulacak, $project projesinin numarası $number. Yayın yapılmadı."
  exit 1
fi
runtime_sa="$number-compute@developer.gserviceaccount.com"
billing=$(gcloud billing projects describe "$project" --format='value(billingEnabled)' 2>/dev/null || echo unknown)
if [[ "$target" != old && "$billing" != True && "$billing" != true ]]; then
  echo "$project projesinde faturalandırma açık değil (Firebase Spark planı). Cloud Run için Blaze planı gerekir. Yayın yapılmadı."
  exit 1
fi

dir=$(mktemp -d "$HOME/vardiya112-server.XXXXXX")
echo "Çalışma dizini $dir"
cd "$dir"

secret_list=""
resource_flags=()
iam_roles=()
if gcloud run services describe "$service" --project "$project" --region "$region" --format=json > service.json 2>/dev/null; then
  mode=update
  old_revision=$(jq -er '.status.latestReadyRevisionName' service.json)
  has_salt=$(jq -r '[.spec.template.spec.containers[0].env // [] | .[].name] | index("PULSE_SALT") != null' service.json)
  env_flags=()
  [[ "$has_salt" == true ]] || env_flags=(--update-env-vars "PULSE_SALT=$(openssl rand -hex 32)")
  echo "Proje $project • hizmet $service var, şu anki sürüm $old_revision. Ayarlar korunacak, yalnız kod yenilenecek."
elif [[ "$target" == old ]]; then
  echo "Eski sunucu $service, $project projesinde bulunamadı. Yayın yapılmadı."
  exit 1
else
  mode=create
  have_old=$(gcloud projects describe "$old_project" --format='value(projectNumber)')
  [[ "$have_old" == "$old_number" ]] || { echo "Eski sunucu projesi $old_project bulunamadı veya numarası farklı. Yayın yapılmadı."; exit 1; }
  gcloud run services describe "$service" --project "$old_project" --region "$region" --format=json > old.json
  c='.spec.template.spec.containers[0]'
  # Düz değişkenler: Cloud Run'ın kendi verdiği adlar dışında hepsi, değerleri ekrana yazılmadan dosyaya.
  jq "[$c.env // [] | .[] | select(.value != null) | select(.name | test(\"^(PORT|K_SERVICE|K_REVISION|K_CONFIGURATION|GCLOUD_PROJECT|GOOGLE_CLOUD_PROJECT)\$\") | not)] | map({(.name): .value}) | add // {}" old.json > env.json
  # Veri vardiya112 projesinde; sunucu da onu kullanır.
  jq --arg p "$project" '. + {FIREBASE_PROJECT_ID: $p}' env.json > env2.json && mv env2.json env.json
  if ! jq -e 'has("PULSE_SALT")' env.json >/dev/null; then
    jq --arg s "$(openssl rand -hex 32)" '. + {PULSE_SALT: $s}' env.json > env2.json && mv env2.json env.json
  fi
  echo "Taşınacak ortam değişkenleri (yalnız adlar): $(jq -r 'keys | join(", ")' env.json)"
  jq -r "$c.env // [] | .[] | select(.valueFrom.secretKeyRef != null) | [.name, (.valueFrom.secretKeyRef.name | split(\"/\") | last), (.valueFrom.secretKeyRef.key // \"latest\")] | @tsv" old.json > secrets.tsv
  if [[ -s secrets.tsv ]]; then
    echo "Secret Manager'dan kopyalanacak gizli değerler (yalnız adlar): $(cut -f1 secrets.tsv | paste -sd, -)"
  fi
  if [[ $(jq "[.spec.template.spec.volumes // [] | .[]] | length" old.json) != 0 ]]; then
    echo 'Uyarı: eski sunucuda dosya olarak bağlanan birim var; bu betik onu taşımaz. Yayın yapılmadı.'
    exit 1
  fi
  mem=$(jq -r "$c.resources.limits.memory // empty" old.json)
  cpu=$(jq -r "$c.resources.limits.cpu // empty" old.json)
  tmo=$(jq -r '.spec.template.spec.timeoutSeconds // empty' old.json)
  conc=$(jq -r '.spec.template.spec.containerConcurrency // empty' old.json)
  maxi=$(jq -r '.spec.template.metadata.annotations["autoscaling.knative.dev/maxScale"] // empty' old.json)
  [[ -n "$mem" ]] && resource_flags+=(--memory "$mem")
  [[ -n "$cpu" ]] && resource_flags+=(--cpu "$cpu")
  [[ -n "$tmo" ]] && resource_flags+=(--timeout "$tmo")
  [[ -n "$conc" ]] && resource_flags+=(--concurrency "$conc")
  [[ -n "$maxi" ]] && resource_flags+=(--max-instances "$maxi")
  iam_roles=(roles/datastore.user roles/firebaseauth.viewer roles/storage.objectAdmin)
  echo "Proje $project • hizmet $service yok, eski sunucunun ayarlarıyla kurulacak. Eski sunucuya dokunulmayacak."
fi

git clone --quiet --depth 1 --branch main https://github.com/tufanuysl/Vardiya112-React.git src
echo "Kurulacak kod: main $(git -C src rev-parse --short HEAD)"
read -rp 'Sunucuyu kurmak için YAYINLA yazın > ' answer
[[ "$answer" == YAYINLA ]] || { echo 'İptal edildi.'; exit 1; }

gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com \
  secretmanager.googleapis.com --project "$project"

if [[ "$mode" == create ]]; then
  for role in "${iam_roles[@]}"; do
    gcloud projects add-iam-policy-binding "$project" --member "serviceAccount:$runtime_sa" --role "$role" \
      --condition=None --quiet > /dev/null
  done
  while IFS=$'\t' read -r var secret version <&3; do
    [[ -n "$var" ]] || continue
    if ! gcloud secrets describe "$secret" --project "$project" > /dev/null 2>&1; then
      gcloud secrets create "$secret" --project "$project" --replication-policy automatic --quiet > /dev/null
    fi
    gcloud secrets versions access "$version" --secret "$secret" --project "$old_project" \
      | gcloud secrets versions add "$secret" --project "$project" --data-file=- > /dev/null
    gcloud secrets add-iam-policy-binding "$secret" --project "$project" \
      --member "serviceAccount:$runtime_sa" --role roles/secretmanager.secretAccessor --quiet > /dev/null
    secret_list+="${secret_list:+,}$var=$secret:latest"
    echo "Gizli değer kopyalandı: $var"
  done 3< secrets.tsv
  secret_flags=()
  [[ -n "$secret_list" ]] && secret_flags=(--update-secrets "$secret_list")
  gcloud run deploy "$service" --source src --project "$project" --region "$region" --quiet \
    --allow-unauthenticated --service-account "$runtime_sa" --env-vars-file env.json \
    "${resource_flags[@]}" "${secret_flags[@]}"
  rm -f env.json
else
  gcloud run deploy "$service" --source src --project "$project" --region "$region" --quiet "${env_flags[@]}"
  # Trafik eski bir sürüme sabitlenmişse yeni sürüm boşta kalmasın.
  gcloud run services update-traffic "$service" --project "$project" --region "$region" --to-latest --quiet > /dev/null
fi

url=$(gcloud run services describe "$service" --project "$project" --region "$region" --format='value(status.url)')
new_revision=$(gcloud run services describe "$service" --project "$project" --region "$region" --format='value(status.latestReadyRevisionName)')
echo "Yeni sürüm $new_revision • adres $url"
[[ "$url" == "$expected_url" ]] || echo "Uyarı: adres uygulamadaki $expected_url ile aynı değil; telefonlar eski sunucuda kalır."
if curl --fail -sS "$expected_url/api/health" > health.json \
  && jq -e '.ok == true and .services.firestoreAdminReady == true' health.json > /dev/null; then
  echo 'Sağlık denetimi geçti: sunucu çalışıyor ve Firestore erişimi var.'
else
  if [[ "$target" == old ]]; then
    echo 'Sağlık denetimi geçmedi. Aşağıdaki komutla önceki sürüme dönebilirsiniz.'
  else
    echo 'Sağlık denetimi geçmedi. Telefonlar bu sunucuya geçmez, eski sunucuda kalır.'
  fi
  jq -c '{ok, services: {firestoreAdminReady: .services.firestoreAdminReady}}' health.json 2>/dev/null || true
fi
[[ "$target" == old ]] || echo 'Telefonları eski sunucuya döndürmek gerekirse (bir sonraki açılışta kendiliğinden dönerler):'
[[ "$target" == old ]] || echo "  gcloud run services remove-iam-policy-binding $service --project $project --region $region --member=allUsers --role=roles/run.invoker"
[[ "$mode" == update ]] && echo "Önceki sürüme dönmek için: gcloud run services update-traffic $service --project $project --region $region --to-revisions=$old_revision=100"
exit 0
