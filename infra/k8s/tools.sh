#!/usr/bin/env bash
# Herramientas locales del laboratorio, sin instalar nada en el sistema.
set -euo pipefail
cd "$(dirname "$0")/../.."
[[ $(uname -sm) == 'Linux x86_64' ]]
umask 077
mkdir -p data/e5/bin
cd data/e5/bin
get() {
  local name=$1 hash=$2 url=$3
  if ! echo "$hash  $name" | sha256sum --status -c -; then
    curl -fsSL --retry 3 "$url" -o "$name.part"
    echo "$hash  $name.part" | sha256sum -c -
    mv "$name.part" "$name"
  fi
}
get kind 517ab7fc89ddeed5fa65abf71530d90648d9638ef0c4cde22c2c11f8097b8889 https://github.com/kubernetes-sigs/kind/releases/download/v0.30.0/kind-linux-amd64
get kubectl cfda68cba5848bc3b6c6135ae2f20ba2c78de20059f68789c090166d6abc3e2c https://dl.k8s.io/release/v1.34.0/bin/linux/amd64/kubectl
get helm.tgz a7f81ce08007091b86d8bd696eb4d86b8d0f2e1b9f6c714be62f82f96a594496 https://get.helm.sh/helm-v3.19.0-linux-amd64.tar.gz
tar -xzf helm.tgz --strip-components=1 linux-amd64/helm
chmod 700 kind kubectl helm
./kind version
./kubectl version --client
./helm version --short
