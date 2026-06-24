# Alibaba Cloud Deployment Proof

BoundedOps depends on Alibaba Cloud in two ways: the backend **runs on Alibaba Cloud ECS**, and all
agent reasoning **runs on Qwen Cloud** (Alibaba Cloud Model Studio / DashScope).

## 1. Qwen Cloud usage (code-file links)

The backend talks to Qwen exclusively through the OpenAI-compatible DashScope endpoint:

- **`apps/api/boundedops/qwen/client.py`** — `DashScopeClient` constructs an OpenAI client against
  `DASHSCOPE_BASE_URL` (`https://dashscope-intl.aliyuncs.com/compatible-mode/v1`) with `DASHSCOPE_API_KEY`.
- **`apps/api/boundedops/qwen/model_router.py`** — routes each agent role to a Qwen model: `qwen-flash`
  (fast), `qwen-plus` (reasoning), `qwen-max` (judge).
- **`apps/api/boundedops/config.py`** — the `DASHSCOPE_*` / `QWEN_MODEL_*` settings.

Every agent in the society (`apps/api/boundedops/agents/`) reasons via this client; tool execution is
mediated by the Tool Broker (`apps/api/boundedops/tools/broker.py`).

## 2. Backend on Alibaba Cloud ECS

Deployment is automated by `infra/alibaba/deploy_ecs.sh` (systemd unit + nginx reverse proxy). See
`infra/alibaba/README.md` for the full runbook.

### Fill in after deploying (operator action required)

> The maintainer provisions the ECS instance and completes the fields below — these cannot be
> pre-filled because they reference a live account-owned instance.

- **ECS region / instance ID:** `cn-hangzhou / i-xxxxxxxx`
- **Public endpoint:** `http://<your-ecs-public-ip>`
- **Health check output:**

  ```
  $ curl http://<your-ecs-public-ip>/api/health
  {"status":"ok","service":"boundedops"}
  ```

- **Screenshot:** add `docs/diagrams/ecs-console.png` showing the running ECS instance in the
  Alibaba Cloud console, and `docs/diagrams/health-curl.png` showing the live health response.

## 3. Verification checklist

- [ ] ECS instance running (Alibaba Cloud Linux 3 / Ubuntu 22.04), security group opens TCP 80.
- [ ] `systemctl status boundedops-api` is active.
- [ ] `curl http://<public-ip>/api/health` returns ok from outside the instance.
- [ ] `DASHSCOPE_API_KEY` is set in `/opt/boundedops/.env`; a society run completes against Qwen Cloud.
