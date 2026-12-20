'use strict';
const http = require('node:http');
const path = require('node:path');
const fs = require('node:fs');
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.webp': 'image/webp',
};
function server(prefix = '/') {
  const root = fs.realpathSync('dist');
  return http.createServer((req, res) => {
    try {
      const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
      if (!pathname.startsWith(prefix)) throw Error();
      const file = fs.realpathSync(path.join(root, pathname.slice(prefix.length)));
      if (file !== root && !file.startsWith(root + path.sep)) throw Error();
      if (fs.statSync(file).isDirectory()) {
        if (!pathname.endsWith('/')) {
          res.writeHead(301, { Location: encodeURI(pathname + '/') });
          return res.end();
        }
        return send(fs.realpathSync(path.join(file, 'index.html')));
      }
      send(file);
      function send(file) {
        if (!file.startsWith(root + path.sep)) throw Error();
        const data = fs.readFileSync(file);
        res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' });
        res.end(data);
      }
    } catch {
      res.writeHead(404);
      res.end('Not found');
    }
  });
}
module.exports = server;
if (require.main === module)
  server().listen(5173, '127.0.0.1', () => console.log('DDL StudyLeaf → http://127.0.0.1:5173/'));
