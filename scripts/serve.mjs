import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname } from 'node:path';

const directory = new URL('../site/', import.meta.url);
const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8', '.prg': 'application/octet-stream',
  '.bin': 'application/octet-stream', '.png': 'image/png',
  '.txt': 'text/plain; charset=utf-8', '.woff2': 'font/woff2'
};
const port = Number(process.env.PORT || 4173);
createServer(async (request, response) => {
  try {
    const pathname = new URL(request.url, 'http://localhost').pathname;
    const url = new URL(`.${pathname}`, directory);
    if (!url.href.startsWith(directory.href)) throw new Error('Outside site directory');
    const file = url.pathname.endsWith('/') ? new URL('index.html', url) : url;
    if (!(await stat(file)).isFile()) throw new Error('Not a file');
    response.writeHead(200, { 'Content-Type': types[extname(file.pathname)] || 'application/octet-stream' });
    createReadStream(file).pipe(response);
  } catch {
    response.writeHead(404, { 'Content-Type': 'text/plain' }).end('File not found');
  }
}).listen(port, '127.0.0.1', () => console.log(`Syndicate Systems at http://127.0.0.1:${port}/`));
