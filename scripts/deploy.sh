#!/usr/bin/env bash
set -Eeuo pipefail
umask 077

new_api_image=${1:?API image is required}
new_migrate_image=${2:?Migration image is required}

compose_file=compose.prod.yaml
env_file=.env
env_next=.env.next
env_previous=.env.previous
state_file=.api-image

if [[ ! -f "$compose_file" ]]; then
  echo "Missing $compose_file in $(pwd)" >&2
  exit 1
fi

if [[ ! -f "$env_next" ]]; then
  echo "Missing $env_next in $(pwd)" >&2
  exit 1
fi

previous_api_image=""
if [[ -s "$state_file" ]]; then
  previous_api_image=$(tr -d '\r\n' < "$state_file")
fi

if [[ -f "$env_file" ]]; then
  cp "$env_file" "$env_previous"
  chmod 600 "$env_previous"
fi

read_env_value() {
  local key=$1 file=$2 line value
  [[ -f "$file" ]] || return 0
  line=$(grep -E "^${key}=" "$file" | tail -n 1 || true)
  [[ -n "$line" ]] || return 0
  value=${line#*=}
  if [[ $value == \'*\' ]]; then
    value=${value#\'}
    value=${value%\'}
  elif [[ $value == \"*\" ]]; then
    value=${value#\"}
    value=${value%\"}
  fi
  printf '%s' "$value"
}

run_compose() {
  local env_path=$1
  local api_image=$2
  shift 2
  JOB_COLLECTOR_IMAGE="$api_image" \
  JOB_COLLECTOR_MIGRATE_IMAGE="$new_migrate_image" \
    docker compose --env-file "$env_path" -f "$compose_file" "$@"
}

wait_for_health() {
  local port=$1
  local attempts=${HEALTH_ATTEMPTS:-15}
  local interval=${HEALTH_INTERVAL_SECONDS:-2}
  local body

  for (( attempt = 1; attempt <= attempts; attempt += 1 )); do
    if body=$(curl --fail --silent --max-time 2 "http://127.0.0.1:${port}/health" 2>/dev/null) \
      && [[ "$body" == '{"status":"ok"}' ]]; then
      return 0
    fi
    if (( attempt < attempts )); then
      sleep "$interval"
    fi
  done

  return 1
}

rollback() {
  if [[ -z "$previous_api_image" ]]; then
    echo "No previous API image is recorded; cannot roll back" >&2
    return 1
  fi
  if [[ ! -f "$env_previous" ]]; then
    echo "No previous runtime environment is available; cannot roll back" >&2
    return 1
  fi

  cp "$env_previous" "$env_file" || return 1
  chmod 600 "$env_file" || return 1

  run_compose "$env_file" "$previous_api_image" \
    up -d --no-deps --force-recreate job-collector || return 1

  local previous_port
  previous_port=$(read_env_value APP_PORT "$env_file")
  previous_port=${previous_port:-3000}
  wait_for_health "$previous_port" || return 1
  return 0
}

new_port=$(read_env_value APP_PORT "$env_next")
new_port=${new_port:-3000}

rollback_needed=false
rollback_attempted=false
rollback_failed=false
succeeded=false

cleanup() {
  local status=$?
  trap - EXIT

  if [[ "$succeeded" != true && "$rollback_needed" == true && "$rollback_attempted" != true ]]; then
    rollback_attempted=true
    echo "Deployment failed; attempting to roll back API" >&2
    if rollback; then
      echo "Rolled back to previous API image" >&2
    else
      rollback_failed=true
      echo "Rollback failed; manual intervention is required" >&2
    fi
  fi

  rm -f "$env_next"
  if [[ "$succeeded" == true || "$rollback_failed" != true ]]; then
    rm -f "$env_previous"
  fi

  exit "$status"
}
trap cleanup EXIT

echo "Pulling $new_api_image and $new_migrate_image"
docker pull "$new_api_image"
docker pull "$new_migrate_image"

echo "Ensuring PostgreSQL is running"
run_compose "$env_next" "$new_api_image" up -d --wait postgres

echo "Applying database migrations"
run_compose "$env_next" "$new_api_image" --profile tools run --rm -T migrate < /dev/null

echo "Ensuring NATS is running"
run_compose "$env_next" "$new_api_image" up -d --wait nats

rollback_needed=true

echo "Starting $new_api_image"
run_compose "$env_next" "$new_api_image" \
  up -d --no-deps --force-recreate job-collector

if ! wait_for_health "$new_port"; then
  echo "New API did not become healthy on port $new_port" >&2
  exit 1
fi

mv "$env_next" "$env_file"
chmod 600 "$env_file"

printf '%s\n' "$new_api_image" > "${state_file}.tmp"
mv "${state_file}.tmp" "$state_file"
chmod 600 "$state_file"

succeeded=true
rm -f "$env_previous"

echo "Deployment healthy: $new_api_image"
