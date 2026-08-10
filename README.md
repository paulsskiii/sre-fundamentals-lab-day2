# SRE Fundamentals — Lab Repository

Course lab repository for **Core SRE Fundamentals** (5-Day Instructor-Led Course).
This repo holds the single running-example app used in every code-along for the
rest of the week, starting with Day 1's Guided Code-Alongs 1.3 and 1.4.

## Contents

- [`demo-app/`](demo-app/) — the SRE Demo App: a small Node.js/Express service
  exposing `/`, `/api/data`, `/api/slow`, and `/api/error`, each supporting
  env-var or query-param-driven latency and error injection.
- [`k8s/`](k8s/) — Kubernetes manifests (`deployment.yaml`, `service.yaml`)
  used to deploy the demo app to a local Minikube cluster in Code-Along 1.4.

## The Demo App

| Route | Behavior |
|---|---|
| `GET /healthz` | Plain health check, never delayed or failed. Used for k8s probes. |
| `GET /` | App info. Subject to injection. |
| `GET /api/data` | Sample JSON data. Subject to injection. |
| `GET /api/slow` | Same as `/api/data`, but **defaults to a 3000ms delay** so it demonstrates latency out of the box. |
| `GET /api/error` | Same as `/api/data`, but **defaults to always returning an error** so it demonstrates failure out of the box. |

### Injection knobs

Every route except `/healthz` reads three knobs, each resolved as
**query param > environment variable > route default**:

| Knob | Env var | Query param | Meaning |
|---|---|---|---|
| Latency | `LATENCY_MS` | `?latency=<ms>` | Milliseconds to sleep before responding. |
| Error rate | `ERROR_RATE` | `?error_rate=<0-1>` | Probability of returning an error instead of a normal response. |
| Error code | `ERROR_CODE` | `?error_code=<status>` | HTTP status code to return when an error is triggered. |

Examples:

```bash
# Force a 2s delay on the normally-fast /api/data route
curl "http://<url>/api/data?latency=2000"

# Make /api/slow respond immediately instead of its default 3s delay
curl "http://<url>/api/slow?latency=0"

# Make /api/error succeed instead of its default 100% failure rate
curl "http://<url>/api/error?error_rate=0"

# Force a 503 instead of the default 500
curl "http://<url>/api/error?error_code=503"
```

The same knobs can be set cluster-wide via the `env:` block in
[`k8s/deployment.yaml`](k8s/deployment.yaml).

## Quickstart (Day 1, Code-Along 1.4)

Run from inside a terminal with `docker`/`minikube` already set up
(Code-Alongs 1.1–1.3):

```bash
eval $(minikube docker-env)
docker build -t sre-demo-app:1.0 ./demo-app

kubectl apply -f k8s/deployment.yaml
kubectl apply -f k8s/service.yaml
kubectl get pods -w

minikube service sre-demo-app --url
```

Then, using the URL printed by `minikube service`:

```bash
curl <url>/api/data
curl <url>/api/slow
curl <url>/api/error
```

## Running locally (without Kubernetes)

```bash
cd demo-app
npm install
npm start
# in another terminal
curl http://localhost:3000/api/data
```
