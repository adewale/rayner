// Local static host for built explainers. Applies each HTML artifact's generated header recipe.
import { createServer, type ServerResponse } from 'node:http';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { stat, readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
const mime: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};
// Watch is a preview-server concern. Never add a connection or a second script to the
// standalone file. Serve HTML and CSP from the same successful build, even during a save.
type Build = { html: string; receipt: Record<string, unknown> };
export function watchedPage(initial: Build) {
  let current = initial;
  const listeners = new Set<ServerResponse>();
  const message = () => 'data: ' + JSON.stringify(current.receipt.artifactHash) + '\n\n';
  return {
    update(next: Build) {
      current = next;
      for (const client of listeners) client.write(message());
    },
    listen(res: ServerResponse) {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' });
      // Also closes the race between requesting a page and connecting to its event stream.
      res.write(message());
      listeners.add(res);
      res.once('close', () => listeners.delete(res));
    },
    page(res: ServerResponse) {
      const script = `new EventSource('/.rayner-watch').onmessage=e=>{if(JSON.parse(e.data)!==${JSON.stringify(current.receipt.artifactHash)})location.reload()}`;
      const hash = createHash('sha256').update(script).digest('base64');
      const policy = (current.receipt.headers as Record<string, string>)['Content-Security-Policy']!;
      res.setHeader('Content-Security-Policy', policy.replace('script-src ', `script-src 'sha256-${hash}' `).replace("connect-src 'none'", "connect-src 'self'"));
      res.setHeader('Cache-Control', 'no-store');
      // The preview's header widens the page's policy for this script and its event stream; the page's
      // own <meta> copy, which a browser would enforce as well, gives way to it.
      res.end(current.html.replace(/<meta http-equiv="Content-Security-Policy" content="[^"]*">/, '').replace(/<\/body>(?=<\/html>\s*$)/, () => `<script>${script}</script></body>`));
    },
    close() { for (const client of listeners) client.end(); },
  };
}

/** Serve `root` on 127.0.0.1 (port 0 picks a free one); `/` redirects to `index`. */
export async function serve(root: string, port: number, index: string, watch?: ReturnType<typeof watchedPage>): Promise<{ url: string; close(): void }> {
  root = resolve(root);
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url!, 'http://127.0.0.1');
      if (url.pathname === '/') {
        res.writeHead(302, { location: '/' + index + url.search });
        res.end();
        return;
      }
      const path = decodeURIComponent(url.pathname);
      if (watch && path === '/.rayner-watch') return watch.listen(res);
      if (watch && path === '/' + index) {
        res.setHeader('Content-Type', mime['.html']!);
        res.setHeader('X-Content-Type-Options', 'nosniff');
        return watch.page(res);
      }
      const file = resolve(root, '.' + path + (path.endsWith('/') ? 'index.html' : ''));
      if (!file.startsWith(root + sep)) {
        res.writeHead(403);
        res.end();
        return;
      }
      const info = await stat(file);
      if (!info.isFile()) throw Object.assign(new Error('Not found'), { code: 'ENOENT' });
      res.setHeader('Content-Type', mime[extname(file)] ?? 'application/octet-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      if (file.endsWith('.html')) {
        try {
          const headers = JSON.parse(await readFile(file + '.headers.json', 'utf8'));
          for (const [k, v] of Object.entries(headers)) res.setHeader(k, String(v));
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
        }
      }
      let start = 0,
        end = info.size - 1;
      if (req.headers.range) {
        const match = req.headers.range.match(/^bytes=(\d*)-(\d*)$/);
        if (!match || (!match[1] && !match[2])) {
          res.writeHead(416, { 'Content-Range': `bytes */${info.size}` });
          res.end();
          return;
        }
        if (!match[1]) start = Math.max(0, info.size - Number(match[2]));
        else {
          start = Number(match[1]);
          if (match[2]) end = Math.min(end, Number(match[2]));
        }
        if (start > end || start >= info.size) {
          res.writeHead(416, { 'Content-Range': `bytes */${info.size}` });
          res.end();
          return;
        }
        res.statusCode = 206;
        res.setHeader('Content-Range', `bytes ${start}-${end}/${info.size}`);
      }
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Content-Length', end - start + 1);
      if (req.method === 'HEAD') {
        res.end();
        return;
      }
      createReadStream(file, { start, end })
        .on('error', () => res.destroy())
        .pipe(res);
    } catch (error) {
      res.statusCode = (error as NodeJS.ErrnoException).code === 'ENOENT' ? 404 : 400;
      res.end('Not found');
    }
  });
  await new Promise<void>((done, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => {
      server.off('error', reject);
      done();
    });
  });
  return {
    url: `http://127.0.0.1:${(server.address() as { port: number }).port}`,
    close: () => { watch?.close(); server.close(); },
  };
}
