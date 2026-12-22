#!/usr/bin/env bash
# Google Cloud Shell. Only replace the default Firestore rules after checking the live baseline.
set -euo pipefail
umask 077
project=vardiya112
dir=$(mktemp -d "$HOME/vardiya112-spark.XXXXXX")
echo "Çalışma ve yedek dizini $dir"
cd "$dir"
git clone --quiet --depth 4 --branch main https://github.com/tufanuysl/Vardiya112-React.git src
cd src
test "$(git rev-parse HEAD^)" = 7dfba23da4c3587e193d3605b6e2d5a793437d8c || { echo 'main değişti. Güncel kuralları kontrol edin.'; exit 1; }
echo 'c4a198aa03f7bb6b9bc8f91d06aa0fafe7e189371694ca2f0825782240525860  firestore.rules' | sha256sum -c -
cp firestore.rules ../spark.rules
git show HEAD^:firestore.rules > ../previous.rules
git restore --source=HEAD^ firestore.rules
git diff 8d1dda1^ 8d1dda1 -- firestore.rules | git apply -R
cp firestore.rules ../baseline.rules
git restore firestore.rules
cd ..
api(){
  local token
  token=$(gcloud auth print-access-token)
  curl --fail-with-body -sS -H "Authorization: Bearer $token" -H "x-goog-user-project: $project" -H 'Content-Type: application/json' "$@"
}
rules=https://firebaserules.googleapis.com/v1
release=projects/$project/releases/cloud.firestore
api "$rules/$release" > release.json
old=$(jq -er .rulesetName release.json)
api "$rules/$old" > ruleset.json
jq -ej '.source.files|select(length==1)|.[0].content' ruleset.json > live.rules
if cmp -s live.rules spark.rules; then echo 'Spark kuralları zaten yayında.'; exit 0; fi
python3 - <<'PY'
from pathlib import Path
import difflib
def lines(name):
    return [x.strip() for x in Path(name+'.rules').read_text().splitlines() if x.strip() and not x.strip().startswith('//')]
live=lines('live')
if live not in [lines('baseline'),lines('previous'),lines('spark')]:
    print('\n'.join(difflib.unified_diff(lines('baseline'),live,'beklenen','canli',lineterm='')))
    sys.exit('Beklenmeyen fark var. Yayın yapılmadı.')
PY
echo "Proje $project • (default) • önceki sürüm $old"
read -rp 'Yalnızca Firestore kurallarını güncellemek için YAYINLA yazın > ' answer
[[ "$answer" == YAYINLA ]] || { echo 'İptal edildi.'; exit 1; }
jq -n --rawfile c spark.rules '{source:{files:[{name:"firestore.rules",content:$c}]}}' > new.json
api -X POST --data-binary @new.json "$rules/projects/$project/rulesets" > created.json
new=$(jq -er .name created.json)
jq -n --arg n "$release" --arg r "$new" '{release:{name:$n,rulesetName:$r},updateMask:"rulesetName"}' > update.json
[[ $(api "$rules/$release" | jq -er .rulesetName) == "$old" ]] || { echo 'Canlı kurallar değişti. Yayın durdu.'; exit 1; }
api -X PATCH --data-binary @update.json "$rules/$release" > result.json
[[ $(api "$rules/$release" | jq -er .rulesetName) == "$new" ]] || { echo 'Yayın doğrulanamadı.'; exit 1; }
echo "Spark kuralları yayında. Sürüm $new"
