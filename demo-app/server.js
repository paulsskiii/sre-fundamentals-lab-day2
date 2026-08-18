const express = require('express');
const client = require('prom-client');

const app = express();
const PORT = process.env.PORT || 3000;

client.collectDefaultMetrics();

const httpRequestsTotal = new client.Counter({
  name: 'http_requests_total',
  help: 'Total number of HTTP requests',
  labelNames: ['method', 'route', 'status'],
});

const httpRequestDurationSeconds = new client.Histogram({
  name: 'http_request_duration_seconds',
  help: 'HTTP request duration in seconds',
  labelNames: ['method', 'route', 'status'],
  buckets: [0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
});

// Records request count + duration for every route, including /metrics itself.
app.use((req, res, next) => {
  const endTimer = httpRequestDurationSeconds.startTimer();
  res.on('finish', () => {
    const route = req.route ? req.route.path : req.path;
    const labels = { method: req.method, route, status: res.statusCode };
    httpRequestsTotal.inc(labels);
    endTimer(labels);

    const level = res.statusCode >= 500 ? 'error' : 'info';
    console.log(`level=${level} method=${req.method} path=${req.path} status=${res.statusCode}`);
  });
  next();
});

app.get('/metrics', async (req, res) => {
  res.set('Content-Type', client.register.contentType);
  res.end(await client.register.metrics());
});

function envNumber(name, fallback) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function queryNumber(req, name, fallback) {
  const raw = req.query[name];
  if (raw === undefined || raw === '') return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Shared latency/error injection for every demo route.
// Resolution order per knob: query param > env var > route default.
function injection(routeDefaults = {}) {
  return async (req, res, next) => {
    const latencyMs = queryNumber(
      req,
      'latency',
      envNumber('LATENCY_MS', routeDefaults.latencyMs ?? 0)
    );
    const errorRate = queryNumber(
      req,
      'error_rate',
      envNumber('ERROR_RATE', routeDefaults.errorRate ?? 0)
    );
    const errorCode = queryNumber(
      req,
      'error_code',
      envNumber('ERROR_CODE', routeDefaults.errorCode ?? 500)
    );

    if (latencyMs > 0) {
      await sleep(latencyMs);
    }

    if (errorRate > 0 && Math.random() < errorRate) {
      return res.status(errorCode).json({
        error: true,
        code: errorCode,
        message: `Injected failure (error_rate=${errorRate})`,
        path: req.path,
      });
    }

    req.injected = { latencyMs, errorRate, errorCode };
    next();
  };
}

// Not subject to injection: used for k8s liveness/readiness probes so
// students cranking up ERROR_RATE/LATENCY_MS for a lab doesn't fight the probes.
app.get('/healthz', (req, res) => {
  res.status(200).json({ status: 'ok' });
});

app.get('/', injection(), (req, res) => {
  res.json({
    service: 'sre-demo-app',
    message: 'SRE Fundamentals demo app is running',
    endpoints: ['/', '/api/data', '/api/slow', '/api/error'],
    injected: req.injected,
  });
});

app.get('/api/data', injection(), (req, res) => {
  res.json({
    service: 'sre-demo-app',
    data: [
      { id: 1, name: 'checkout-service', status: 'healthy' },
      { id: 2, name: 'payments-service', status: 'healthy' },
      { id: 3, name: 'inventory-service', status: 'healthy' },
    ],
    injected: req.injected,
  });
});

// Defaults to a noticeable delay so it "just works" for demoing slowness;
// override with LATENCY_MS env var or ?latency=<ms>.
app.get('/api/slow', injection({ latencyMs: 3000 }), (req, res) => {
  res.json({
    service: 'sre-demo-app',
    message: 'This response was intentionally delayed',
    injected: req.injected,
  });
});

// Defaults to always failing so it "just works" for demoing errors;
// override with ERROR_RATE/ERROR_CODE env vars or ?error_rate=&?error_code=.
app.get('/api/error', injection({ errorRate: 1, errorCode: 500 }), (req, res) => {
  res.json({
    service: 'sre-demo-app',
    message: 'This response succeeded (error was not triggered this time)',
    injected: req.injected,
  });
});

app.use((req, res) => {
  res.status(404).json({ error: true, code: 404, message: 'Not found' });
});

app.listen(PORT, () => {
  console.log(`sre-demo-app listening on port ${PORT}`);
});
