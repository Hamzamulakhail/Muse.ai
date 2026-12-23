import { spawn, type ChildProcess } from 'child_process';
import fs from 'fs';
import net from 'net';
import path from 'path';
import tls from 'tls';
import type { WireGuardErrorCode } from '../src/types/account';
import { isValidAccountId } from './accountStore';

const MAX_CONFIG_BYTES = 64 * 1024;
const LOCAL_BIND_HOST = '127.0.0.1';
const VERIFY_TARGET_HOST = 'muse.ai';
const VERIFY_TARGET_PORT = 443;

export interface StartTunnelResult {
  ok: true;
  port: number;
  proxyUrl: string;
}

export interface StartTunnelFailure {
  ok: false;
  errorCode: WireGuardErrorCode;
  detail?: string;
}

interface ActiveTunnel {
  accountId: string;
  port: number;
  process: ChildProcess;
  runtimeConfigPath: string;
  stopping: boolean;
}

/**
 * Validates raw WireGuard .conf content before storing it.
 * Checks required sections/keys and rejects oversized or malformed files.
 */
export function validateWireGuardConfig(raw: string): { ok: true } | { ok: false; error: string } {
  if (!raw || raw.trim().length === 0) {
    return { ok: false, error: 'Configuration file is empty.' };
  }
  if (Buffer.byteLength(raw, 'utf-8') > MAX_CONFIG_BYTES) {
    return { ok: false, error: 'Configuration file is too large (max 64 KB).' };
  }
  const hasInterface = /^\s*\[Interface\]\s*$/im.test(raw);
  const hasPeer = /^\s*\[Peer\]\s*$/im.test(raw);
  const hasPrivateKey = /^\s*PrivateKey\s*=\s*\S+/im.test(raw);
  const hasPublicKey = /^\s*PublicKey\s*=\s*\S+/im.test(raw);
  const hasEndpoint = /^\s*Endpoint\s*=\s*\S+/im.test(raw);

  if (!hasInterface || !hasPrivateKey) {
    return { ok: false, error: 'Missing [Interface] or PrivateKey in .conf file.' };
  }
  if (!hasPeer || !hasPublicKey || !hasEndpoint) {
    return { ok: false, error: 'Missing [Peer], PublicKey, or Endpoint in .conf file.' };
  }
  return { ok: true };
}

function allocateLoopbackPort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on('error', reject);
    server.listen(0, LOCAL_BIND_HOST, () => {
      const addr = server.address();
      if (!addr || typeof addr === 'string') {
        server.close(() => reject(new Error('Could not determine free loopback port.')));
        return;
      }
      const { port } = addr;
      server.close((err) => {
        if (err) reject(err);
        else resolve(port);
      });
    });
  });
}

function waitForPort(port: number, timeoutMs: number): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  return new Promise((resolve) => {
    const tryConnect = (): void => {
      const socket = net.createConnection({ host: LOCAL_BIND_HOST, port });
      let done = false;
      const finish = (ok: boolean): void => {
        if (done) return;
        done = true;
        socket.destroy();
        if (ok) {
          resolve(true);
        } else if (Date.now() < deadline) {
          setTimeout(tryConnect, 150);
        } else {
          resolve(false);
        }
      };
      socket.setTimeout(500);
      socket.once('connect', () => finish(true));
      socket.once('timeout', () => finish(false));
      socket.once('error', () => finish(false));
    };
    tryConnect();
  });
}

/**
 * Performs a real, ultra-lightweight SOCKS5 (remote DNS ATYP=0x03) + TLS handshake
 * through the local wireproxy port to prove the WireGuard tunnel is actually connected
 * and not expired before allowing the account to open.
 */
function verifySocks5Tunnel(port: number, timeoutMs: number): Promise<boolean> {
  return new Promise((resolve) => {
    let settled = false;
    let tlsSocket: tls.TLSSocket | null = null;
    const rawSocket = net.createConnection({ host: LOCAL_BIND_HOST, port });

    const finish = (ok: boolean): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (tlsSocket && !tlsSocket.destroyed) tlsSocket.destroy();
      if (!rawSocket.destroyed) rawSocket.destroy();
      resolve(ok);
    };

    const timer = setTimeout(() => finish(false), timeoutMs);

    rawSocket.once('error', () => finish(false));
    rawSocket.once('close', () => {
      if (!settled) finish(false);
    });

    rawSocket.once('connect', () => {
      // SOCKS5 greeting: VER=5, NMETHODS=1, METHOD=0 (no auth)
      rawSocket.write(Buffer.from([0x05, 0x01, 0x00]));
    });

    let stage: 'greeting' | 'connect' | 'tls' = 'greeting';
    let buffer = Buffer.alloc(0);

    const onData = (chunk: Buffer): void => {
      buffer = Buffer.concat([buffer, chunk]);

      if (stage === 'greeting') {
        if (buffer.length < 2) return;
        if (buffer[0] !== 0x05 || buffer[1] !== 0x00) {
          finish(false);
          return;
        }
        buffer = buffer.subarray(2);
        stage = 'connect';

        const hostBuf = Buffer.from(VERIFY_TARGET_HOST, 'ascii');
        const portBuf = Buffer.alloc(2);
        portBuf.writeUInt16BE(VERIFY_TARGET_PORT, 0);
        // VER=5, CMD=CONNECT(1), RSV=0, ATYP=DOMAIN(3) => DNS resolved inside the tunnel!
        const req = Buffer.concat([
          Buffer.from([0x05, 0x01, 0x00, 0x03, hostBuf.length]),
          hostBuf,
          portBuf,
        ]);
        rawSocket.write(req);
      }

      if (stage === 'connect') {
        if (buffer.length < 5) return;
        if (buffer[0] !== 0x05 || buffer[1] !== 0x00) {
          finish(false);
          return;
        }
        const atyp = buffer[3];
        let needed = 0;
        if (atyp === 0x01) needed = 4 + 4 + 2; // IPv4
        else if (atyp === 0x04) needed = 4 + 16 + 2; // IPv6
        else if (atyp === 0x03) needed = 4 + 1 + buffer[4] + 2; // Domain
        else {
          finish(false);
          return;
        }
        if (buffer.length < needed) return;

        // SOCKS5 CONNECT succeeded — verify end-to-end TLS handshake over the tunnel.
        stage = 'tls';
        rawSocket.off('data', onData);
        tlsSocket = tls.connect({
          socket: rawSocket,
          servername: VERIFY_TARGET_HOST,
          rejectUnauthorized: true,
        });
        tlsSocket.once('secureConnect', () => finish(true));
        tlsSocket.once('error', () => finish(false));
      }
    };

    rawSocket.on('data', onData);
  });
}

/**
 * Manages isolated per-account wireproxy child processes.
 * Routes ONLY that specific account's Electron session via a loopback SOCKS5 port;
 * never modifies Windows routing or system-wide internet.
 */
export class WireGuardManager {
  private readonly wgDir: string;
  private readonly tunnels = new Map<string, ActiveTunnel>();
  private readonly onUnexpectedExit: (accountId: string) => void;

  constructor(userDataDir: string, onUnexpectedExit: (accountId: string) => void) {
    this.wgDir = path.resolve(userDataDir, 'wireguard');
    this.onUnexpectedExit = onUnexpectedExit;
    fs.mkdirSync(this.wgDir, { recursive: true });
    this.cleanupOrphanRuntimeFiles();
  }

  private cleanupOrphanRuntimeFiles(): void {
    try {
      for (const entry of fs.readdirSync(this.wgDir)) {
        if (entry.startsWith('runtime-') && entry.endsWith('.conf')) {
          fs.rmSync(path.join(this.wgDir, entry), { force: true });
        }
      }
    } catch {
      // Ignore cleanup errors on startup.
    }
  }

  private getConfigPath(accountId: string): string {
    if (!isValidAccountId(accountId)) {
      throw new Error('Invalid account ID.');
    }
    const resolved = path.resolve(this.wgDir, `${accountId}.conf`);
    if (!resolved.startsWith(this.wgDir + path.sep)) {
      throw new Error('Invalid WireGuard config path.');
    }
    return resolved;
  }

  private getRuntimeConfigPath(accountId: string): string {
    if (!isValidAccountId(accountId)) {
      throw new Error('Invalid account ID.');
    }
    const resolved = path.resolve(this.wgDir, `runtime-${accountId}.conf`);
    if (!resolved.startsWith(this.wgDir + path.sep)) {
      throw new Error('Invalid WireGuard runtime config path.');
    }
    return resolved;
  }

  private resolveBinaryPath(): string | null {
    const exeName = process.platform === 'win32' ? 'wireproxy.exe' : 'wireproxy';
    const candidates: string[] = [];

    if (process.resourcesPath) {
      candidates.push(path.join(process.resourcesPath, 'bin', exeName));
    }
    candidates.push(path.join(__dirname, '../build/bin', exeName));
    candidates.push(path.join(process.cwd(), 'build', 'bin', exeName));

    for (const candidate of candidates) {
      if (fs.existsSync(candidate)) {
        return candidate;
      }
    }
    return null;
  }

  hasConfig(accountId: string): boolean {
    try {
      return fs.existsSync(this.getConfigPath(accountId));
    } catch {
      return false;
    }
  }

  saveConfig(accountId: string, sourceFilePath: string): { ok: true; fileName: string } | { ok: false; error: string } {
    let raw: string;
    let stat: fs.Stats;
    try {
      stat = fs.statSync(sourceFilePath);
      if (!stat.isFile() || stat.size > MAX_CONFIG_BYTES) {
        return { ok: false, error: 'Invalid or oversized .conf file (max 64 KB).' };
      }
      raw = fs.readFileSync(sourceFilePath, 'utf-8');
    } catch {
      return { ok: false, error: 'Could not read the selected file.' };
    }

    const validation = validateWireGuardConfig(raw);
    if (!validation.ok) {
      return validation;
    }

    const destPath = this.getConfigPath(accountId);
    fs.mkdirSync(this.wgDir, { recursive: true });
    fs.writeFileSync(destPath, raw, { encoding: 'utf-8', mode: 0o600 });

    const baseName = path.basename(sourceFilePath).replace(/[\r\n\t]+/g, ' ').trim().slice(0, 80);
    return { ok: true, fileName: baseName || 'wireguard.conf' };
  }

  deleteConfig(accountId: string): void {
    this.stopTunnel(accountId);
    try {
      fs.rmSync(this.getConfigPath(accountId), { force: true });
    } catch {
      // Ignore missing file errors.
    }
  }

  async startAndVerify(accountId: string): Promise<StartTunnelResult | StartTunnelFailure> {
    // Reuse already-running healthy tunnel for this account if present.
    const existing = this.tunnels.get(accountId);
    if (existing && !existing.stopping && existing.process.exitCode === null) {
      const stillHealthy = await verifySocks5Tunnel(existing.port, 8000);
      if (stillHealthy) {
        return {
          ok: true,
          port: existing.port,
          proxyUrl: `socks5://${LOCAL_BIND_HOST}:${existing.port}`,
        };
      }
      this.stopTunnel(accountId);
    }

    const wgConfigPath = this.getConfigPath(accountId);
    if (!fs.existsSync(wgConfigPath)) {
      return { ok: false, errorCode: 'NO_CONFIG' };
    }

    const rawConfig = fs.readFileSync(wgConfigPath, 'utf-8');
    if (!validateWireGuardConfig(rawConfig).ok) {
      return { ok: false, errorCode: 'INVALID_CONFIG' };
    }

    const binaryPath = this.resolveBinaryPath();
    if (!binaryPath) {
      return { ok: false, errorCode: 'BINARY_MISSING' };
    }

    const port = await allocateLoopbackPort();
    const runtimeConfigPath = this.getRuntimeConfigPath(accountId);
    // Forward slashes avoid INI escape quirks on Windows paths.
    const normalizedWgPath = wgConfigPath.replace(/\\/g, '/');
    const runtimeContent = `WGConfig = ${normalizedWgPath}\n\n[Socks5]\nBindAddress = ${LOCAL_BIND_HOST}:${port}\n`;
    fs.writeFileSync(runtimeConfigPath, runtimeContent, { encoding: 'utf-8', mode: 0o600 });

    let child: ChildProcess;
    try {
      child = spawn(binaryPath, ['-c', runtimeConfigPath], {
        stdio: ['ignore', 'ignore', 'pipe'],
        windowsHide: true,
      });
    } catch (err) {
      try {
        fs.rmSync(runtimeConfigPath, { force: true });
      } catch {
        // Ignore cleanup failure.
      }
      return {
        ok: false,
        errorCode: 'START_FAILED',
        detail: err instanceof Error ? err.message : String(err),
      };
    }

    let exitedEarly = false;
    let stderrText = '';
    child.stderr?.on('data', (chunk: Buffer) => {
      if (stderrText.length < 400) {
        stderrText += chunk.toString('utf-8');
      }
    });

    const tunnel: ActiveTunnel = {
      accountId,
      port,
      process: child,
      runtimeConfigPath,
      stopping: false,
    };
    this.tunnels.set(accountId, tunnel);

    child.once('exit', () => {
      exitedEarly = true;
      const current = this.tunnels.get(accountId);
      if (current === tunnel) {
        this.tunnels.delete(accountId);
        try {
          fs.rmSync(tunnel.runtimeConfigPath, { force: true });
        } catch {
          // Ignore cleanup failure.
        }
        if (!tunnel.stopping) {
          this.onUnexpectedExit(accountId);
        }
      }
    });

    child.once('error', () => {
      exitedEarly = true;
    });

    // Wait for local SOCKS5 listener to bind.
    const portReady = await waitForPort(port, 4500);
    if (!portReady || exitedEarly) {
      this.stopTunnel(accountId);
      return {
        ok: false,
        errorCode: 'START_FAILED',
        detail: stderrText.trim().slice(0, 180) || undefined,
      };
    }

    // Prove the tunnel actually reaches the internet (catches expired/revoked/wrong .conf!).
    const verified = await verifySocks5Tunnel(port, 12000);
    if (!verified || exitedEarly) {
      this.stopTunnel(accountId);
      return {
        ok: false,
        errorCode: 'TIMEOUT',
        detail: stderrText.trim().slice(0, 180) || undefined,
      };
    }

    return {
      ok: true,
      port,
      proxyUrl: `socks5://${LOCAL_BIND_HOST}:${port}`,
    };
  }

  stopTunnel(accountId: string): void {
    const tunnel = this.tunnels.get(accountId);
    if (tunnel) {
      tunnel.stopping = true;
      this.tunnels.delete(accountId);
      try {
        if (tunnel.process.exitCode === null) {
          tunnel.process.kill();
        }
      } catch {
        // Process already exited.
      }
      try {
        fs.rmSync(tunnel.runtimeConfigPath, { force: true });
      } catch {
        // Ignore cleanup failure.
      }
    }
  }

  stopAll(): void {
    for (const id of Array.from(this.tunnels.keys())) {
      this.stopTunnel(id);
    }
    this.cleanupOrphanRuntimeFiles();
  }
}
