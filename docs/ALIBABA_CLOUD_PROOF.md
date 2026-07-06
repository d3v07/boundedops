# Alibaba Cloud Deployment Proof

**Deployment status: LIVE.** The backend runs on a live Alibaba Cloud ECS instance and is reachable
over the public internet.

- **Region / instance:** US (Virginia) / `i-0xi9194vapsjkovwtt99`
- **Public endpoint:** `http://47.85.30.140`
- **Health check:**

  ```
  $ curl http://47.85.30.140/api/health
  {"status":"ok","service":"boundedops"}
  ```

- **Deployed via:** `infra/alibaba/deploy_ecs.sh` (systemd unit `boundedops-api`, unprivileged
  `boundedops` service user, nginx reverse proxy on port 80 → uvicorn on `127.0.0.1:8000`).
- **Qwen Cloud:** `DASHSCOPE_API_KEY` is set on the instance; every agent turn and negotiation step
  calls `dashscope-intl.aliyuncs.com` from this box.

The runbook and checklist below are the reference steps used to stand this up (kept for anyone
redeploying to a fresh instance).

## 1. Qwen Cloud usage (live today, code-file links)

The backend talks to Qwen exclusively through the OpenAI-compatible DashScope endpoint:

- **`apps/api/boundedops/qwen/client.py`** — `DashScopeClient` constructs an OpenAI client against
  `DASHSCOPE_BASE_URL` (`https://dashscope-intl.aliyuncs.com/compatible-mode/v1`) with `DASHSCOPE_API_KEY`.
- **`apps/api/boundedops/qwen/model_router.py`** — routes each agent role to a Qwen model: `qwen-flash`
  (fast), `qwen-plus` (reasoning), `qwen-max` (judge).
- **`apps/api/boundedops/config.py`** — the `DASHSCOPE_*` / `QWEN_MODEL_*` settings.

Every agent in the society (`apps/api/boundedops/agents/`) reasons via this client; tool execution is
mediated by the Tool Broker (`apps/api/boundedops/tools/broker.py`).

## 2. Backend on Alibaba Cloud ECS (deploy target)

Deployment is automated by `infra/alibaba/deploy_ecs.sh` (unprivileged systemd unit + nginx reverse
proxy). See `infra/alibaba/README.md` for the reference runbook; the copy-paste version is below.

## 3. Deploy runbook (copy-paste)

Run these on a fresh Alibaba Cloud ECS instance. The deploy script is the single source of truth for
the install — do not hand-roll a parallel `pip`/`uv` path; everything below either calls the script
or sets the things the script can't (your secret, your DNS).

```bash
# --- on your workstation: provision the instance ---
# Alibaba Cloud console → ECS → Create Instance:
#   Image:          Alibaba Cloud Linux 3  (or Ubuntu 22.04)
#   Spec:           2 vCPU / 4 GB  (sufficient for the demo)
#   Security group: allow inbound TCP 22 (SSH) and TCP 80 (HTTP)
#   Network:        assign a public IP (or bind an EIP)

# --- SSH in ---
ssh root@[ECS_PUBLIC_IP]

# --- fetch + run the deploy script (installs Python 3.12 + nginx, clones to
#     /opt/boundedops, builds the venv, creates the unprivileged boundedops
#     user, installs the systemd unit, configures nginx) ---
# REPO_URL defaults to https://github.com/d3v07/boundedops.git; export it to override.
git clone https://github.com/d3v07/boundedops.git /tmp/boundedops
bash /tmp/boundedops/infra/alibaba/deploy_ecs.sh

# --- set the Qwen Cloud secret, then restart ---
sudo nano /opt/boundedops/.env          # set DASHSCOPE_API_KEY (Alibaba Cloud Model Studio)
sudo systemctl restart boundedops-api

# --- verify locally on the box, then from outside ---
curl http://localhost/api/health
curl http://[ECS_PUBLIC_IP]/api/health
```

> Local development uses `uv` (see the repository README). The ECS deploy script provisions the venv
> with `pip` so the instance needs no extra tooling — both install the same backend package; pick the
> script on the server and `uv` on your laptop, not a third variant.

Expected health response once deployed:

```
{"status":"ok","service":"boundedops"}
```

## 4. Evidence to capture after deploying (checklist)

- [x] **Region / instance ID:** US (Virginia) / `i-0xi9194vapsjkovwtt99`
- [x] **Public endpoint:** `http://47.85.30.140`
- [ ] **ECS console screenshot** → `docs/diagrams/ecs-console.png` (instance shown Running in the
      Alibaba Cloud console).
- [ ] **`systemctl status boundedops-api`** active/running (paste output or screenshot).
- [x] **Live `/api/health`** from outside the box — `curl http://47.85.30.140/api/health` returns
      `{"status":"ok","service":"boundedops"}`. Screenshot/recording for submission →
      `docs/diagrams/health-curl.png`.
- [ ] **Qwen round-trip:** trigger one society run on the instance and confirm it completes against
      Qwen Cloud (events/verdict appear), proving the `DASHSCOPE_API_KEY` path works end-to-end.

## 5. Pre-deploy security group / config checklist

- [ ] ECS image is Alibaba Cloud Linux 3 or Ubuntu 22.04; security group opens TCP 22 + TCP 80.
- [ ] `DASHSCOPE_API_KEY` set in `/opt/boundedops/.env` (never committed to the repo).
- [ ] Service runs as `boundedops` (not root) — `systemctl show boundedops-api -p User`.
- [ ] Before any non-demo exposure: terminate TLS and enable HSTS per the TLS block in
      `infra/alibaba/nginx.conf`.
