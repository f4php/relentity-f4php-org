import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { build, createServer } from 'vite';

const { values } = parseArgs({
  options: {
    host: { type: 'string' },
    port: { type: 'string', default: '5173' },
    strictPort: { type: 'boolean' },
    'no-open': { type: 'boolean' },
  },
});

const configFile = fileURLToPath(new URL('../vite.config.js', import.meta.url));
const publicDirectory = fileURLToPath(new URL('../public/', import.meta.url));
const watcher = await build({ configFile, build: { watch: {} } });
let server;

try {
  await new Promise((resolve, reject) => {
    watcher.on('event', event => {
      if (event.code === 'BUNDLE_END') {
        if (server) server.hot.send({ type: 'full-reload', path: '*' });
        else resolve();
      }
      if (event.code === 'ERROR' && !server) reject(event.error);
    });
  });

  server = await createServer({
    root: publicDirectory,
    configFile: false,
    publicDir: false,
    appType: 'mpa',
    optimizeDeps: { noDiscovery: true },
    server: {
      host: values.host,
      port: Number(values.port),
      strictPort: values.strictPort,
      open: !values['no-open'],
      watch: null,
      fs: { allow: [publicDirectory] },
    },
  });
  server.httpServer.once('close', () => watcher.close());
  await server.listen();
  server.printUrls();
} catch (error) {
  await Promise.all([watcher.close(), server?.close()]);
  throw error;
}
