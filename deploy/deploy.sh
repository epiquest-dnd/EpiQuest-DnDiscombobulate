#!/usr/bin/env bash
# Déploiement sur le VPS, lancé par GitHub Actions en tant que `deploy` (docs/technique/exploitation.md §5).
#
#   deploy.sh production|preproduction   < jeton GHCR sur l'entrée standard
#
# Le workflow a déposé les fichiers du commit déployé dans incoming/. Le script :
#   1. les installe dans /srv/epiquest ;
#   2. télécharge l'image de l'environnement ;
#   3. démarre sa base, applique les migrations Drizzle et importe le SRD ;
#   4. redémarre son serveur et attend qu'il soit sain ;
#   5. démarre ou recharge Caddy, puis fait le ménage dans les vieilles images.
set -euo pipefail

cd /srv/epiquest

case "${1:-}" in
  production) server=server db=db ;;
  preproduction) server=server-preprod db=db-preprod ;;
  *)
    echo "usage: $0 production|preproduction" >&2
    exit 2
    ;;
esac

compose() {
  docker compose -f compose.yaml -f compose.vps.yaml "$@"
}

# 1. Fichiers du dépôt. `cat >` réécrit le fichier sur place : un fichier monté dans un
#    conteneur (Caddyfile.vps) garde son inode, le conteneur voit donc la nouvelle version.
for file in compose.yaml compose.vps.yaml Caddyfile.vps deploy.sh; do
  cat "incoming/$file" > "$file"
done
rm -rf incoming

# 2. Image. Le jeton du workflow n'est valable que pendant le job ; on se déconnecte quand même.
docker login ghcr.io --username github-actions --password-stdin > /dev/null
trap 'docker logout ghcr.io > /dev/null' EXIT
compose pull "$server"

# 3. Base, migrations et données du SRD, avant que le nouveau serveur ne démarre.
#    L'import est idempotent : sans changement du cache, il n'écrit que sa ligne import_version.
compose up -d --wait "$db"
compose run --rm --no-deps "$server" node apps/server/src/db/migrate.ts
compose run --rm --no-deps "$server" node apps/server/src/modules/srd/cli/import.ts

# 4. Serveur : --wait attend le healthcheck de l'image (/api/health).
compose up -d --wait --wait-timeout 120 "$server"

# 5. Proxy : recréé si sa configuration Compose a changé, sinon rechargé sans coupure.
#    --no-deps : ne pas démarrer le serveur de l'autre environnement (son image peut ne pas exister encore).
compose up -d --no-deps caddy
compose exec -T caddy caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile

# Le disque fait 40 Go : on garde une semaine d'images pour pouvoir revenir en arrière.
docker image prune -af --filter "until=168h" > /dev/null

compose ps "$server" "$db" caddy
