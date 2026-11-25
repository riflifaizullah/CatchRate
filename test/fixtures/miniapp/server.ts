import http from 'node:http';

const server = http.createServer((req, res) => {
  const url = new URL(req.url || '/', 'http://127.0.0.1');

  if (req.method === 'GET' && url.pathname === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: true, app: 'miniapp' }));
    return;
  }

  if (req.method === 'GET' && url.pathname === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(`<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><title>Mini App</title></head>
<body>
  <h1>Mini App</h1>
  <p id="price">Price: 10</p>
  <p id="count">Count: 0</p>
  <button id="inc" type="button">Add one</button>
  <script>
    let n = 0;
    const btn = document.getElementById('inc');
    const out = document.getElementById('count');
    if (btn && out) {
      btn.addEventListener('click', () => {
        n += 1;
        out.textContent = 'Count: ' + n;
      });
    }
  </script>
</body>
</html>`);
    return;
  }

  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Not found');
});

server.listen(0, '127.0.0.1', () => {
  const addr = server.address();
  if (addr && typeof addr === 'object') {
    process.stdout.write(`READY ${addr.port}\n`);
  }
});
