'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const ROOT_DIR = path.resolve(__dirname, '../dist');
const HOST = '127.0.0.1';
const PORT = Number(process.env.PORT) || 3000;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.cjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8'
};

function sendError(res, status, message) {
  res.writeHead(status, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  res.end(message);
}

function createServer(rootDir = ROOT_DIR) {
  const resolvedRoot = path.resolve(rootDir);

  return http.createServer((req, res) => {
    if (!req.method || !['GET', 'HEAD'].includes(req.method)) {
      sendError(res, 405, '405 Method Not Allowed');
      return;
    }

    const rawUrl = req.url || '/';
    const queryIdx = rawUrl.indexOf('?');
    const rawPath = queryIdx >= 0 ? rawUrl.slice(0, queryIdx) : rawUrl;

    let decodedPath;
    try {
      decodedPath = decodeURIComponent(rawPath);
    } catch {
      sendError(res, 400, '400 Bad Request');
      return;
    }

    if (decodedPath.includes('\0')) {
      sendError(res, 400, '400 Bad Request');
      return;
    }

    const relativePath = decodedPath === '/' ? 'index.html' : decodedPath.replace(/^\/+/, '');
    const targetPath = path.resolve(resolvedRoot, relativePath);

    if (targetPath !== resolvedRoot && !targetPath.startsWith(resolvedRoot + path.sep)) {
      sendError(res, 403, '403 Forbidden');
      return;
    }

    fs.stat(targetPath, (statErr, stats) => {
      if (statErr) {
        if (statErr.code === 'ENOENT' || statErr.code === 'ENOTDIR') {
          sendError(res, 404, '404 Not Found');
        } else {
          sendError(res, 500, '500 Internal Server Error');
        }
        return;
      }

      if (stats.isDirectory()) {
        sendError(res, 403, '403 Forbidden');
        return;
      }

      const ext = path.extname(targetPath).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';

      res.writeHead(200, {
        'Content-Type': contentType,
        'Content-Length': stats.size,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff'
      });

      if (req.method === 'HEAD') {
        res.end();
        return;
      }

      const stream = fs.createReadStream(targetPath);
      stream.on('error', () => {
        if (!res.headersSent) {
          sendError(res, 500, '500 Internal Server Error');
        } else {
          res.destroy();
        }
      });
      stream.pipe(res);
    });
  });
}

if (require.main === module) {
  const server = createServer(ROOT_DIR);
  server.listen(PORT, HOST, () => {
    console.log(`Adu Pintar F1 Dev Server berjalan di http://${HOST}:${PORT}`);
  });
}

module.exports = { createServer, ROOT_DIR, MIME_TYPES };
