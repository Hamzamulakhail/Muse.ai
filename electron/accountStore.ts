import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {
  ACCOUNT_COLORS,
  clampSidebarWidth,
  normalizePlatform,
  SIDEBAR_WIDTH,
  type Account,
  type AppLanguage,
} from '../src/types/account';

export interface StoredData {
  version: 1;
  accounts: Account[];
  activeAccountId: string | null;
  sidebarCollapsed: boolean;
  sidebarWidth: number;
  language: AppLanguage;
}

const ACCOUNT_ID_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;
const HEX_COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;
const ALLOWED_PROXY_PROTOCOLS = new Set(['http:', 'https:', 'socks4:', 'socks5:']);

export function isValidAccountId(value: unknown): value is string {
  return typeof value === 'string' && ACCOUNT_ID_PATTERN.test(value);
}

export function sanitizeAccountName(value: unknown): string {
  if (typeof value !== 'string') {
    throw new Error('Account name must be text.');
  }
  const trimmed = value.replace(/[\r\n\t]+/g, ' ').trim();
  if (!trimmed) {
    throw new Error('Please enter an account name.');
  }
  if (trimmed.length > 60) {
    return trimmed.slice(0, 60);
  }
  return trimmed;
}

export function sanitizeColor(value: unknown, fallbackIndex = 0): string {
  if (typeof value === 'string' && HEX_COLOR_PATTERN.test(value)) {
    return value.toUpperCase();
  }
  return ACCOUNT_COLORS[fallbackIndex % ACCOUNT_COLORS.length];
}

export function sanitizeLanguage(value: unknown): AppLanguage {
  return value === 'en' ? 'en' : 'ps';
}

/**
 * Validates an optional user-supplied proxy URL (scheme + host + port only; strips credentials).
 * Empty string clears the proxy.
 */
export function sanitizeProxyUrl(value: unknown): string {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') {
    throw new Error('Invalid proxy format.');
  }
  const trimmed = value.trim();
  if (!trimmed) return '';

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Proxy must be a valid URL like http://host:port or socks5://host:port');
  }

  if (!ALLOWED_PROXY_PROTOCOLS.has(parsed.protocol)) {
    throw new Error('Only http://, https://, socks4://, and socks5:// proxies are supported.');
  }
  if (!parsed.hostname) {
    throw new Error('Proxy hostname is required.');
  }
  // Never persist embedded proxy usernames or passwords.
  const portPart = parsed.port ? `:${parsed.port}` : '';
  return `${parsed.protocol}//${parsed.hostname}${portPart}`;
}

function createDefaultData(): StoredData {
  return {
    version: 1,
    accounts: [],
    activeAccountId: null,
    sidebarCollapsed: false,
    sidebarWidth: SIDEBAR_WIDTH,
    language: 'ps',
  };
}

/**
 * Persists only non-sensitive account metadata (id, display name, marker color, optional host-only proxy, timestamps).
 * Never stores emails, usernames, passwords, tokens, or session cookies.
 */
export class AccountStore {
  private readonly filePath: string;
  private data: StoredData;

  constructor(userDataDir: string) {
    const resolvedDir = path.resolve(userDataDir);
    this.filePath = path.resolve(resolvedDir, 'accounts.json');
    if (!this.filePath.startsWith(resolvedDir + path.sep)) {
      throw new Error('Invalid store file path');
    }
    this.data = this.load();
  }

  private load(): StoredData {
    try {
      if (!fs.existsSync(this.filePath)) {
        return createDefaultData();
      }
      const raw = fs.readFileSync(this.filePath, 'utf-8');
      const parsed: unknown = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') {
        return createDefaultData();
      }

      const record = parsed as Record<string, unknown>;
      const rawAccounts = Array.isArray(record.accounts) ? record.accounts : [];
      const seenIds = new Set<string>();
      const accounts: Account[] = [];

      for (const item of rawAccounts) {
        if (!item || typeof item !== 'object') continue;
        const entry = item as Record<string, unknown>;
        if (!isValidAccountId(entry.id) || seenIds.has(entry.id)) continue;
        if (typeof entry.name !== 'string' || !entry.name.trim()) continue;

        let proxyUrl = '';
        try {
          proxyUrl = sanitizeProxyUrl(entry.proxyUrl);
        } catch {
          proxyUrl = '';
        }

        const wgEnabled = Boolean(entry.wgEnabled);
        const wgHasConfig = Boolean(entry.wgHasConfig);
        const wgConfigName =
          typeof entry.wgConfigName === 'string' && entry.wgConfigName.trim()
            ? entry.wgConfigName.trim().slice(0, 80)
            : undefined;

        const platform = normalizePlatform(entry.platform);

        seenIds.add(entry.id);
        const nowIso = new Date().toISOString();
        accounts.push({
          id: entry.id,
          name: sanitizeAccountName(entry.name),
          color: sanitizeColor(entry.color, accounts.length),
          ...(platform === 'tiktok' ? { platform } : {}),
          ...(proxyUrl ? { proxyUrl } : {}),
          ...(wgEnabled ? { wgEnabled } : {}),
          ...(wgHasConfig ? { wgHasConfig } : {}),
          ...(wgConfigName ? { wgConfigName } : {}),
          createdAt: typeof entry.createdAt === 'string' ? entry.createdAt : nowIso,
          lastUsedAt: typeof entry.lastUsedAt === 'string' ? entry.lastUsedAt : nowIso,
        });
      }

      const rawActive = record.activeAccountId;
      const activeAccountId =
        isValidAccountId(rawActive) && seenIds.has(rawActive)
          ? rawActive
          : (accounts[0]?.id ?? null);

      const sidebarCollapsed = Boolean(record.sidebarCollapsed);
      const sidebarWidth = clampSidebarWidth(record.sidebarWidth);
      const language = sanitizeLanguage(record.language);

      return {
        version: 1,
        accounts,
        activeAccountId,
        sidebarCollapsed,
        sidebarWidth,
        language,
      };
    } catch {
      return createDefaultData();
    }
  }

  private save(): void {
    const dir = path.dirname(this.filePath);
    fs.mkdirSync(dir, { recursive: true });
    const tempPath = `${this.filePath}.${crypto.randomBytes(6).toString('hex')}.tmp`;
    fs.writeFileSync(tempPath, JSON.stringify(this.data, null, 2), { encoding: 'utf-8', mode: 0o600 });
    fs.renameSync(tempPath, this.filePath);
  }

  getData(): StoredData {
    return {
      version: 1,
      accounts: this.data.accounts.map((acc) => ({ ...acc })),
      activeAccountId: this.data.activeAccountId,
      sidebarCollapsed: this.data.sidebarCollapsed,
      sidebarWidth: this.data.sidebarWidth,
      language: this.data.language,
    };
  }

  getAccount(id: string): Account | undefined {
    const found = this.data.accounts.find((acc) => acc.id === id);
    return found ? { ...found } : undefined;
  }

  createAccount(
    nameInput: unknown,
    colorInput?: unknown,
    proxyInput?: unknown,
    wgEnabledInput?: unknown,
    platformInput?: unknown,
  ): Account {
    const name = sanitizeAccountName(nameInput);
    const color = sanitizeColor(colorInput, this.data.accounts.length);
    const proxyUrl = sanitizeProxyUrl(proxyInput);
    const wgEnabled = Boolean(wgEnabledInput);
    const platform = normalizePlatform(platformInput);
    const now = new Date().toISOString();
    const account: Account = {
      id: crypto.randomUUID(),
      name,
      color,
      ...(platform === 'tiktok' ? { platform } : {}),
      ...(proxyUrl ? { proxyUrl } : {}),
      ...(wgEnabled ? { wgEnabled } : {}),
      createdAt: now,
      lastUsedAt: now,
    };
    this.data.accounts.push(account);
    this.data.activeAccountId = account.id;
    this.save();
    return { ...account };
  }

  renameAccount(
    idInput: unknown,
    nameInput: unknown,
    colorInput?: unknown,
    proxyInput?: unknown,
    wgEnabledInput?: unknown,
  ): Account {
    if (!isValidAccountId(idInput)) {
      throw new Error('Invalid account ID.');
    }
    const target = this.data.accounts.find((acc) => acc.id === idInput);
    if (!target) {
      throw new Error('Account not found.');
    }
    target.name = sanitizeAccountName(nameInput);
    if (colorInput !== undefined) {
      target.color = sanitizeColor(colorInput);
    }
    if (proxyInput !== undefined) {
      const sanitizedProxy = sanitizeProxyUrl(proxyInput);
      if (sanitizedProxy) {
        target.proxyUrl = sanitizedProxy;
      } else {
        delete target.proxyUrl;
      }
    }
    if (wgEnabledInput !== undefined) {
      if (wgEnabledInput) {
        target.wgEnabled = true;
      } else {
        delete target.wgEnabled;
      }
    }
    this.save();
    return { ...target };
  }

  setWgConfig(idInput: unknown, fileName: string): Account {
    if (!isValidAccountId(idInput)) {
      throw new Error('Invalid account ID.');
    }
    const target = this.data.accounts.find((acc) => acc.id === idInput);
    if (!target) {
      throw new Error('Account not found.');
    }
    target.wgHasConfig = true;
    target.wgConfigName = fileName.trim().slice(0, 80) || 'wireguard.conf';
    target.wgEnabled = true;
    this.save();
    return { ...target };
  }

  clearWgConfig(idInput: unknown): Account {
    if (!isValidAccountId(idInput)) {
      throw new Error('Invalid account ID.');
    }
    const target = this.data.accounts.find((acc) => acc.id === idInput);
    if (!target) {
      throw new Error('Account not found.');
    }
    delete target.wgHasConfig;
    delete target.wgConfigName;
    this.save();
    return { ...target };
  }

  setWgEnabled(idInput: unknown, enabled: boolean): Account {
    if (!isValidAccountId(idInput)) {
      throw new Error('Invalid account ID.');
    }
    const target = this.data.accounts.find((acc) => acc.id === idInput);
    if (!target) {
      throw new Error('Account not found.');
    }
    if (enabled) {
      target.wgEnabled = true;
    } else {
      delete target.wgEnabled;
    }
    this.save();
    return { ...target };
  }

  deleteAccount(idInput: unknown): { deleted: Account; nextActiveId: string | null } {
    if (!isValidAccountId(idInput)) {
      throw new Error('Invalid account ID.');
    }
    const index = this.data.accounts.findIndex((acc) => acc.id === idInput);
    if (index === -1) {
      throw new Error('Account not found.');
    }
    const [deleted] = this.data.accounts.splice(index, 1);

    if (this.data.activeAccountId === idInput) {
      const replacement = this.data.accounts[Math.min(index, this.data.accounts.length - 1)];
      this.data.activeAccountId = replacement ? replacement.id : null;
    }

    this.save();
    return { deleted: { ...deleted }, nextActiveId: this.data.activeAccountId };
  }

  selectAccount(idInput: unknown): Account {
    if (!isValidAccountId(idInput)) {
      throw new Error('Invalid account ID.');
    }
    const target = this.data.accounts.find((acc) => acc.id === idInput);
    if (!target) {
      throw new Error('Account not found.');
    }
    target.lastUsedAt = new Date().toISOString();
    this.data.activeAccountId = target.id;
    this.save();
    return { ...target };
  }

  setSidebarCollapsed(collapsed: boolean): boolean {
    this.data.sidebarCollapsed = Boolean(collapsed);
    this.save();
    return this.data.sidebarCollapsed;
  }

  setSidebarWidth(widthInput: unknown): number {
    this.data.sidebarWidth = clampSidebarWidth(widthInput);
    this.save();
    return this.data.sidebarWidth;
  }

  setLanguage(languageInput: unknown): AppLanguage {
    this.data.language = sanitizeLanguage(languageInput);
    this.save();
    return this.data.language;
  }
}
