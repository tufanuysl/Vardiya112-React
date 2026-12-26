#!/usr/bin/env bash
# Google Cloud Shell. Only replace the default Firestore rules after checking the live baseline.
set -euo pipefail
umask 077
project=vardiya112
dir=$(mktemp -d "$HOME/vardiya112-spark.XXXXXX")
echo "Çalışma ve yedek dizini $dir"
cd "$dir"
git clone --quiet --depth 200 --branch main https://github.com/tufanuysl/Vardiya112-React.git src
cd src
echo 'f9d59990f6dec268f73a8d522619c9ed114bfd3bbdc664799e0ec33aa6b8aa76  firestore.rules' | sha256sum -c -
cp firestore.rules ../spark.rules
git show 1c07f3b16fc691e5eb88a7b4dd232aac09b38b2e:firestore.rules > ../anket.rules
git show df0e6c00e73349a93b71ec04f9c005e74289ea7c:firestore.rules > ../kimlik.rules
git show d1c0b1124d999450a4d9c9b96c0231c09ef22910:firestore.rules > ../sunucusuz.rules
git show ab88dd7a57fa6a1ba6dbbf28ca75e4f612df9e70:firestore.rules > ../hafif.rules
git show b9a05a26757e935bfaf16c1971334e226d2bb960:firestore.rules > ../ozellik.rules
git show 2469fb99c98cda4c42c0d474d627b4fac8e279a2:firestore.rules > ../scope.rules
git show fb575faa2fe07c8e577b54c6ca2858e0ee7a1ba7:firestore.rules > ../trail.rules
git show 93808786a5bee337bddab1fd6e8307abde0b9437:firestore.rules > ../approved.rules
git show f54b939ab0a7c218ced2bcf64f325fa3b367bba0:firestore.rules > ../narrow.rules
git show 650d6d93842227f058b703845a22beca443ee261:firestore.rules > ../board.rules
git show 4e17cb05e52d3b5b82dc40d855e1123f21377ffd:firestore.rules > ../pair.rules
git show ada96ea021b6488d3d3950ed8476f5a385ac1833:firestore.rules > ../super.rules
git show 4dd36f81ceac501a9243d13a176d5c121b515ed3:firestore.rules > ../direct.rules
git show b3976512583fd1a1bde33579be723a27dcd4e3be:firestore.rules > ../signed.rules
git show bdc6aa8f298e6f1a310c467f030f0fa8a26343f1:firestore.rules > ../gs.rules
git show 4e0958da969786e386dec2d8a1c8a9fadaab955f:firestore.rules > ../baseline.rules
git show 23b2d7d5406768f90a3aba83136712aacc3f7c77:firestore.rules > ../previous.rules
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
import difflib, sys
def lines(name):
    return [x.strip() for x in Path(name+'.rules').read_text().splitlines() if x.strip() and not x.strip().startswith('//')]
live=lines('live')
if live not in [lines('baseline'),lines('previous'),lines('gs'),lines('direct'),lines('signed'),lines('super'),lines('pair'),lines('board'),lines('narrow'),lines('approved'),lines('trail'),lines('scope'),lines('hafif'),lines('ozellik'),lines('sunucusuz'),lines('kimlik'),lines('anket'),lines('spark')]:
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
