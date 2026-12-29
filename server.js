import { app } from './src/app.js';

const port = process.env.PORT || 3000;
const server = app.listen(port, '0.0.0.0', (err) => {
  if (err) throw err;
  console.log(`Thehrav is running on port ${port}`);
});
// Hosting proxies reuse connections. Node closes idle ones after 5 seconds by default,
// which can surface as random 502 errors, so keep them open longer than the proxy does.
server.keepAliveTimeout = 120_000;
server.headersTimeout = 125_000;
