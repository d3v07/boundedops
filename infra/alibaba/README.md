# Deploying BoundedOps on Alibaba Cloud ECS

The BoundedOps backend (FastAPI) is designed to run on an Alibaba Cloud ECS instance, behind nginx,
managed by systemd. Qwen Cloud (Alibaba Cloud Model Studio, DashScope) is called from the backend —
so the Alibaba Cloud dependency is both the **host** and the **model provider**.

## 1. Provision the ECS instance

- Image: Alibaba Cloud Linux 3 or Ubuntu 22.04.
- Spec: 2 vCPU / 4 GB is sufficient for the demo.
- Security group: allow inbound **TCP 22** (SSH) and **TCP 80** (HTTP).
- Assign a public IP (or bind an EIP).

## 2. Deploy

SSH in, then:

```bash
# REPO_URL defaults to https://github.com/d3v07/boundedops.git — only export it to override (e.g. a fork).
git clone https://github.com/d3v07/boundedops.git /tmp/boundedops && bash /tmp/boundedops/infra/alibaba/deploy_ecs.sh
```

The script installs Python 3.12 and nginx, clones the repo to `/opt/boundedops`, creates a
virtualenv, installs the backend, creates the unprivileged `boundedops` service user and hands it
ownership of `/opt/boundedops`, registers the systemd service, and configures the nginx reverse proxy.

## 3. Configure Qwen Cloud

```bash
sudo nano /opt/boundedops/.env      # set DASHSCOPE_API_KEY (from Alibaba Cloud Model Studio)
sudo systemctl restart boundedops-api
```

`DASHSCOPE_BASE_URL` defaults to `https://dashscope-intl.aliyuncs.com/compatible-mode/v1`. Models:
`qwen-flash` (fast), `qwen-plus` (reasoning), `qwen-max` (judge).

## 4. Verify

```bash
curl http://localhost/api/health
curl http://[ECS_PUBLIC_IP]/api/health
```

Expected: `{"status":"ok","service":"boundedops"}`.

## Operations

```bash
sudo systemctl status boundedops-api      # service status
sudo journalctl -u boundedops-api -f      # structured JSON logs
sudo systemctl restart boundedops-api     # restart after config change
```

## Hardening notes (beyond the hackathon demo)

- The service already runs as the dedicated unprivileged `boundedops` user (created by the deploy
  script). For a manual install: `sudo useradd -r -s /usr/sbin/nologin boundedops` then
  `sudo chown -R boundedops:boundedops /opt/boundedops` before `systemctl enable`.
- Terminate TLS with a certificate (certbot / Alibaba Cloud SSL) and redirect 80→443, then enable
  HSTS. The exact certbot steps and security headers are documented inline in
  [`nginx.conf`](nginx.conf).
- Switch `DATABASE_URL` to a managed Postgres (ApsaraDB) for durability; `docker-compose.yml`
  provides a local Postgres for testing.
