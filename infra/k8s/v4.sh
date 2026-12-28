#!/usr/bin/env bash
# La v4 en el nodo zenit-load, el mismo en el que se midió la v2. Cada corrida va en su espacio de nombres, v4-ID.
#
#   bash infra/k8s/v4.sh imagen                      construye la imagen y la carga en el nodo (un minuto)
#   bash infra/k8s/v4.sh probar PERFIL ID [N]        una corrida con N procesos del servicio, 3 si no se dice
#   bash infra/k8s/v4.sh acabar ID                   sigue una corrida que ha fallado después de la carga, sin repetirla
#   bash infra/k8s/v4.sh tabla ID...                 las corridas en una tabla
#   bash infra/k8s/v4.sh borrar ID                   quita la corrida del nodo. Sus ficheros se quedan
#
# Perfiles y tiempos en docs/e5-v4.md. Cada corrida deja en data/e5v4/ID el informe, las muestras y los registros.
set -euo pipefail
cd "$(dirname "$0")/../.."
umask 077
dir="$PWD/data/e5v4"
nodo=zenit-load-control-plane
mkdir -p "$dir"
# Las credenciales del nodo las tiene la carpeta desde la que se creó con load.sh.
for e5 in "${ZENIT_E5:-$PWD}" "$PWD/../tfg-zenit-k8s"; do [[ -s $e5/data/e52c/kubeconfig ]] && break; done
export PATH="$e5/data/e5/bin:$PATH" KUBECONFIG="$e5/data/e52c/kubeconfig" HELM_CACHE_HOME="$dir/cache" HELM_CONFIG_HOME="$dir/helm"
espacio=v4-ninguno

k() { kubectl --context kind-zenit-load --namespace "$espacio" "$@"; }
hora() { date -u +%H:%M:%S; }

imagen() {
  # Las reglas publicadas son las de la copia de septiembre, con la que se ha medido todo lo demás de la v4.
  local origen=${ZENIT_DATOS:-"$PWD/../tfg-ciberconciencia/data"}/sigma-7e5653f
  rm -rf "$dir/sigma"
  mkdir -p "$dir/sigma"
  for parte in rules/windows rules-threat-hunting/windows rules-emerging-threats; do
    mkdir -p "$dir/sigma/$(dirname "$parte")"
    cp -r "$origen/$parte" "$dir/sigma/$parte"
  done
  chmod -R a+rX "$dir/sigma"   # El contenedor no corre con el usuario que las copia
  docker build -q -f infra/k8s/Dockerfile.v4 -t zenit-e5/v4:v1 .
  # Los pasos de Flink se generan con el mismo código que lleva la imagen.
  mkdir -p "$dir/sql"
  docker run --rm --user "$(id -u):$(id -g)" -v "$dir/sql:/sql" zenit-e5/v4:v1 detection.v4.correlacion /sql
  docker image save --platform linux/amd64 zenit-e5/v4:v1 | docker exec -i "$nodo" ctr -n k8s.io images import --platform linux/amd64 - >/dev/null
}

empezar() {
  echo "$(hora) $1"
  k patch job "$1" --type merge -p '{"spec":{"suspend":false}}' >/dev/null
}

estado_de() { k get job "$1" -o 'jsonpath={.status.conditions[?(@.status=="True")].type}'; }

fallo() {
  # Se deja todo como está para poder mirarlo. Solo se paran el servicio y el emisor.
  echo "$(hora) $1" >&2
  k get pods > "$corrida/pods.log"
  for quien in servicio avisos eventos campanas; do k logs -l "app=$quien" --tail=-1 --prefix > "$corrida/$quien.log" 2>&1 || true; done
  for quien in preparar observar emitir comprobar; do k logs "job/$quien" > "$corrida/$quien.log" 2>&1 || true; done
  tail -n 4 "$corrida"/{preparar,servicio,emitir,observar,comprobar}.log >&2
  k scale statefulset servicio --replicas=0 >/dev/null
  k patch job emitir --type merge -p '{"spec":{"suspend":true}}' >/dev/null || true
  exit 1
}

# El consumo del nodo entero, como en E5.2d: segundos, CPU en microsegundos, memoria y memoria anónima.
muestra() {
  docker exec "$nodo" sh -c 'cd /sys/fs/cgroup; echo "$(cut -d" " -f1 /proc/uptime)" "$(awk "/^usage_usec/ {print \$2}" cpu.stat)" \
    "$(cat memory.current)" "$(awk "/^anon / {print \$2}" memory.stat)"' >> "$corrida/nodo.tsv"
}

esperar() {
  local trabajo=$1 limite=$2 inicio=$SECONDS estado
  while true; do
    estado=$(estado_de "$trabajo")
    [[ $estado == *Complete* ]] && return 0
    [[ $estado == *Fail* ]] && fallo "Ha fallado $trabajo."
    for otro in ${3:-}; do [[ $(estado_de "$otro") == *Fail* ]] && fallo "Ha fallado $otro."; done
    [[ -n ${3:-} ]] && k get pods -l app -o 'jsonpath={range .items[*]}{.metadata.name}{" "}{.status.containerStatuses[0].restartCount}{"\n"}{end}' |
      grep -vE ' 0?$' > "$corrida/reinicios.log" && fallo "Se ha reiniciado $(head -1 "$corrida/reinicios.log")."
    ((SECONDS-inicio < limite)) || fallo "Se ha agotado el tiempo de $trabajo."
    muestra
    sleep 5
  done
}

probar() {
  local perfil=$1 id=$2 procesos=${3:-3}
  [[ $id =~ ^[a-z0-9]([a-z0-9-]{0,29}[a-z0-9])?$ ]] || { echo "Identificador no válido." >&2; exit 2; }
  if kubectl --context kind-zenit-load get pods -A --no-headers | grep -vE '^(kube-system|local-path-storage) ' | grep -qE ' (Running|Pending) '; then
    echo "Hay otra corrida en marcha en el nodo. Dos a la vez no se pueden comparar con nada." >&2
    exit 1
  fi
  espacio="v4-$id"
  corrida="$dir/$id"
  mkdir "$corrida"
  echo "$perfil" > "$corrida/perfil"
  { git rev-parse HEAD; git status --short; } > "$corrida/version"
  kubectl --context kind-zenit-load create namespace "$espacio" >/dev/null
  # Solo las partes que hacen falta del despliegue común, sin sus trabajos de la v2.
  helm template zenit infra/k8s/zenit -n "$espacio" -f infra/k8s/values-v4.yaml --set v4.perfil="$perfil",v4.procesos="$procesos" \
    -s templates/services.yaml -s templates/tasks.yaml -s templates/v4.yaml | k apply -f - >/dev/null
  k wait deployment/{redpanda,warehouse,flink-jobmanager,flink-taskmanager} --for=condition=available --timeout=300s >/dev/null
  empezar preparar
  esperar preparar 300
  k scale statefulset servicio --replicas="$procesos" >/dev/null
  k scale deployment avisos eventos --replicas=1 >/dev/null
  empezar observar
  empezar emitir
  esperar observar 14400 emitir
  esperar emitir 1800
  # El servicio ya no tiene nada que leer. Se para para dejar sitio a Flink.
  k logs -l app=servicio --tail=-1 --prefix > "$corrida/servicio.log"
  k scale statefulset servicio --replicas=0 >/dev/null
  acabar
}

# El cliente de Flink termina bien aunque falle la consulta: hay que mirar lo que ha escrito.
ha_ido() {
  [[ -s $1 ]] && ! grep -Eq '\[ERROR\]|Could not execute SQL' "$1" && grep -q 'Complete execution of the SQL update statement' "$1"
}

# Vuelve a crear un trabajo que ha fallado, con los guiones de ahora.
repetir() {
  k create configmap ensayo --from-file=infra/k8s/zenit/v4 --dry-run=client -o yaml | k replace -f - >/dev/null
  k get job "$1" -o json | python3 -c 'import json, sys
d = json.load(sys.stdin)
d["metadata"], d["spec"]["suspend"] = {"name": d["metadata"]["name"]}, True
for sobra in d["spec"], d["spec"]["template"]["metadata"], d:
    [sobra.pop(k, None) for k in ("selector", "labels", "status")]
print(json.dumps(d))' | k replace --force -f - >/dev/null
}

# Correlación y comprobación. Los datos de la carga siguen en el nodo, así que se puede repetir desde aquí.
acabar() {
  if [[ $(cat "$corrida/perfil") != adjust ]]; then
    # Los ficheros por su nombre: con «.», tar intenta cambiar los permisos de /tmp y no puede.
    (cd "$dir/sql" && tar -cf - ./*.sql) | k exec -i deploy/flink-jobmanager -- tar -xf - -C /tmp
    local paso inicio
    for paso in p1_06_flujo p1_08_emision p2_02_flujo p2_04_emision p3_01_flujo p3_03_emision; do
      ha_ido "$corrida/$paso.log" && continue
      echo "$(hora) $paso"
      inicio=$(date +%s%3N)
      k exec deploy/flink-jobmanager -- ./bin/sql-client.sh -i "/tmp/$paso-comun.sql" -f "/tmp/$paso.sql" > "$corrida/$paso.log" 2>&1 || true
      ha_ido "$corrida/$paso.log" || fallo "Ha fallado $paso."
      echo "$paso $(($(date +%s%3N)-inicio))" >> "$corrida/flink.ms"
    done
  fi
  k scale deployment campanas --replicas=1 >/dev/null
  [[ $(estado_de comprobar) == *Fail* ]] && repetir comprobar
  empezar comprobar
  esperar comprobar 1800
  k logs job/observar > "$corrida/colas.jsonl"
  k logs job/comprobar | tail -1 > "$corrida/comprobar.json"
  python3 infra/k8s/v4_informe.py "$corrida" > "$corrida/informe.json"
  k scale deployment --all --replicas=0 >/dev/null
  echo "$(hora) Informe en $corrida/informe.json"
  python3 infra/k8s/v4_informe.py --tabla "$corrida"
}

case ${1:-} in
  imagen) imagen ;;
  probar) probar "${2:?Falta el perfil}" "${3:?Falta el identificador}" "${@:4:1}" ;;
  acabar) espacio="v4-${2:?Falta el identificador}" corrida="$dir/$2"; acabar ;;
  tabla) shift; python3 infra/k8s/v4_informe.py --tabla "${@/#/$dir/}" ;;
  borrar) kubectl --context kind-zenit-load delete namespace "v4-${2:?Falta el identificador}" ;;
  *) sed -n '2,10p' "$0"; exit 2 ;;
esac
