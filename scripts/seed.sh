#!/usr/bin/env bash
# Runs the seed CLI (backend/cmd/seed) with its settings taken from an env file.
#
#   scripts/seed.sh                 # reads .env.prod in the repo root
#   scripts/seed.sh --env-file .env    # local values instead
#   scripts/seed.sh --yes           # no confirmation prompt
#
# Only the seed's variables are read (specification/operations.md §1). A
# variable already set in the shell wins over the file. The file is parsed,
# never executed, and nothing is written to disk.
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
env_file="$repo_root/.env.prod"
assume_yes=0

while [[ $# -gt 0 ]]; do
  case "$1" in
    --env-file) env_file="${2:?--env-file needs a path}"; shift 2 ;;
    --yes|-y) assume_yes=1; shift ;;
    -h|--help) sed -n '2,10p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) echo "unknown option: $1" >&2; exit 2 ;;
  esac
done

[[ -f "$env_file" ]] || { echo "env file not found: $env_file" >&2; exit 1; }

seed_vars=(APP_ENV DATABASE_URL KEY_ENCRYPTION_SECRET KEY_ENCRYPTION_VERSION
  KEY_ENCRYPTION_SECRET_PREVIOUS KEY_HASH_SECRET
  R2_ACCOUNT_ID R2_ACCESS_KEY_ID R2_SECRET_ACCESS_KEY R2_BUCKET)

is_seed_var() {
  local v
  for v in "${seed_vars[@]}"; do [[ "$v" == "$1" ]] && return 0; done
  return 1
}

while IFS= read -r line || [[ -n "$line" ]]; do
  line="${line%$'\r'}"
  line="${line#"${line%%[![:space:]]*}"}"
  [[ "$line" =~ ^(#|$) ]] && continue
  if [[ "$line" =~ ^export[[:space:]]+(.*)$ ]]; then line="${BASH_REMATCH[1]}"; fi
  [[ "$line" == *=* ]] || continue
  key="${line%%=*}"; key="${key//[[:space:]]/}"
  value="${line#*=}"
  value="${value#"${value%%[![:space:]]*}"}"
  if [[ "$value" =~ ^\"([^\"]*)\"[[:space:]]*(#.*)?$ ]]; then
    value="${BASH_REMATCH[1]}"
  elif [[ "$value" =~ ^\'([^\']*)\'[[:space:]]*(#.*)?$ ]]; then
    value="${BASH_REMATCH[1]}"
  else
    value="${value%%[[:space:]]#*}"
    value="${value%"${value##*[![:space:]]}"}"
  fi
  is_seed_var "$key" || continue
  [[ -n "${!key:-}" ]] && continue # the shell's value wins
  export "$key=$value"
done < "$env_file"

if [[ "${DATABASE_URL:-}" == *@* ]]; then
  db_host="${DATABASE_URL##*@}"; db_host="${db_host%%\?*}"
elif [[ "${DATABASE_URL:-}" =~ host=([^[:space:]]+) ]]; then
  db_host="${BASH_REMATCH[1]}"
elif [[ -n "${DATABASE_URL:-}" ]]; then
  db_host="<set>"
else
  db_host="<unset>"
fi
echo "Seed target"
echo "  env file : $env_file"
echo "  APP_ENV  : ${APP_ENV:-<unset>}"
echo "  database : ${db_host:-<unset>}"
echo "  R2 bucket: ${R2_BUCKET:-<unset: covers are skipped outside production>}"

if [[ $assume_yes -eq 0 ]]; then
  read -r -p "Seed this database? [y/N] " answer
  [[ "$answer" =~ ^[Yy]$ ]] || { echo "Cancelled."; exit 1; }
fi

cd "$repo_root/backend"
exec go run ./cmd/seed
