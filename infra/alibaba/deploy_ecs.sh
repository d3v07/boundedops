#!/usr/bin/env bash
#
# BoundedOps backend deployment for Alibaba Cloud ECS.
# Tested on Alibaba Cloud Linux 3 / Ubuntu 22.04. Run as a sudo-capable user.
#
#   export REPO_URL="https://github.com/d3v07/boundedops.git"   # override the default if forked
#   bash infra/alibaba/deploy_ecs.sh
#
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/boundedops}"
REPO_URL="${REPO_URL:-https://github.com/d3v07/boundedops.git}"
PY="${PY:-python3.12}"

echo ">> Installing system packages"
if command -v dnf >/dev/null 2>&1; then
  sudo dnf install -y "${PY}" git nginx || sudo dnf install -y python3 git nginx
else
  sudo apt-get update -y
  sudo apt-get install -y "${PY}" "${PY}-venv" git nginx || sudo apt-get install -y python3 python3-venv git nginx
fi

echo ">> Fetching source into ${APP_DIR}"
sudo mkdir -p "${APP_DIR}"
sudo chown "$(id -un)" "${APP_DIR}"
if [ -d "${APP_DIR}/.git" ]; then
  git -C "${APP_DIR}" pull --ff-only
else
  git clone "${REPO_URL}" "${APP_DIR}"
fi

echo ">> Creating virtualenv and installing the backend"
cd "${APP_DIR}/apps/api"
"${PY}" -m venv .venv
.venv/bin/pip install -U pip
.venv/bin/pip install -e .

echo ">> Configuring environment"
if [ ! -f "${APP_DIR}/.env" ]; then
  cp "${APP_DIR}/.env.example" "${APP_DIR}/.env"
  echo "   !! Edit ${APP_DIR}/.env and set DASHSCOPE_API_KEY before the first real run."
fi

echo ">> Creating the unprivileged service user and granting it the app dir"
id -u boundedops >/dev/null 2>&1 || sudo useradd -r -s /usr/sbin/nologin boundedops
sudo chown -R boundedops:boundedops "${APP_DIR}"

echo ">> Installing systemd service"
sudo cp "${APP_DIR}/infra/alibaba/boundedops-api.service" /etc/systemd/system/boundedops-api.service
sudo systemctl daemon-reload
sudo systemctl enable --now boundedops-api

echo ">> Installing nginx reverse proxy"
sudo rm -f /etc/nginx/sites-enabled/default
sudo cp "${APP_DIR}/infra/alibaba/nginx.conf" /etc/nginx/conf.d/boundedops.conf
sudo nginx -t
sudo systemctl reload nginx

echo ">> Done. Verify with:"
echo "   curl http://localhost/api/health"
