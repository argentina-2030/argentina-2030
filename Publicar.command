#!/bin/bash
set -e
cd "$(dirname "$0")"
if ! command -v node >/dev/null || ! command -v npm >/dev/null; then
  echo "Primero instalá Node.js LTS desde https://nodejs.org/en/download y volvé a ejecutar este archivo."
  exit 1
fi
if ! node -e 'process.exit(Number(process.versions.node.split(".")[0])>=22?0:1)'; then
  echo "Se requiere Node.js 22 o superior. Actualizalo desde https://nodejs.org/en/download."
  exit 1
fi
echo "Argentina 2030: preparando publicación. Todo se ejecuta en tu computadora."
npm install --no-audit --no-fund --ignore-scripts=false
npm test
npm run publicar
