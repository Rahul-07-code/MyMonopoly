/**
 * Cross-platform dev runner: starts both the authoritative LAN WebSocket/Express
 * server (port 3001 on 0.0.0.0) and the Vite frontend dev server (port 3000 on 0.0.0.0).
 */
import { spawn } from 'child_process';
import path from 'path';
import { getLanIpAddresses, startGameServer } from './index';

async function main() {
  const srv = await startGameServer({
    port: Number(process.env.PORT || 3001),
    host: '0.0.0.0',
    serveStatic: false,
  });

  const ips = getLanIpAddresses();
  console.log(`\n[KMITCoons Backend] Listening on http://${srv.host}:${srv.port} (WS /ws)`);

  const viteBin = path.resolve(process.cwd(), 'node_modules', 'vite', 'bin', 'vite.js');
  const viteProc = spawn(process.execPath, [viteBin, '--port=3000', '--host=0.0.0.0'], {
    stdio: 'inherit',
    env: { ...process.env, PORT: String(srv.port) },
  });

  if (ips.length > 0) {
    console.log(`[KMITCoons LAN] Share this URL with friends on your Wi-Fi: http://${ips[0]}:3000`);
  }

  const shutdown = async () => {
    viteProc.kill();
    await srv.close();
    process.exit(0);
  };

  process.on('SIGINT', () => { void shutdown(); });
  process.on('SIGTERM', () => { void shutdown(); });
  viteProc.on('exit', (code) => {
    void srv.close().then(() => process.exit(code ?? 0));
  });
}

main().catch((err) => {
  console.error('[KMITCoons Dev] Startup failed:', err);
  process.exit(1);
});
