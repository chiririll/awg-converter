import { x25519 } from '@noble/curves/ed25519.js';
import { deflate, inflate } from 'pako';

export type AwgProtocolVersion = '1' | '2' | '3' | '3.1';
export type AwgContainer = 'amnezia-awg' | 'amnezia-awg2';
export type WireGuardContainer = 'amnezia-wireguard';
export type VpnContainer = AwgContainer | WireGuardContainer;
export type VpnProtocol = 'awg' | 'wireguard';

export interface ParsedAwgConfig {
  interface: Record<string, string>;
  peers: Array<Record<string, string>>;
  raw: string;
}

export interface EncodeOptions {
  mtu?: string | number;
  description?: string;
}

export interface DecodeResult {
  config: string;
  json: AmneziaConfig;
  originalLength: number;
  actualLength: number;
  warnings: string[];
  protocol?: VpnProtocol;
  container?: VpnContainer;
}

export interface EncodeResult {
  link: string;
  json: AmneziaConfig;
  parsed: ParsedAwgConfig;
  protocol: VpnProtocol;
  protocolVersion?: AwgProtocolVersion;
  container: VpnContainer;
  warnings: string[];
}

export interface AmneziaConfig {
  containers?: Array<{
    awg?: Record<string, unknown>;
    wireguard?: Record<string, unknown>;
    container?: string;
    [key: string]: unknown;
  }>;
  defaultContainer?: string;
  description?: string;
  dns1?: string;
  dns2?: string;
  hostName?: string;
  nameOverriddenByUser?: boolean;
  [key: string]: unknown;
}

const AWG_BASE_KEYS = ['Jc', 'Jmin', 'Jmax', 'S1', 'S2', 'H1', 'H2', 'H3', 'H4'] as const;
const AWG_2_KEYS = ['S3', 'S4', 'I1', 'I2', 'I3', 'I4', 'I5'] as const;
const AWG_3_KEYS = [
  'HeaderProtectionKey',
  'ContentPaddingAddition',
  'RekeyAfterTime',
  'RekeyTimeout',
  'RejectAfterTime',
  'KeepaliveTimeout',
  'MaxHandshakeAttempts',
] as const;
const AWG_31_KEYS = ['RandomTrailers', 'DisableCookies'] as const;
const AWG_FIELD_ORDER = [...AWG_BASE_KEYS, ...AWG_2_KEYS, ...AWG_3_KEYS, ...AWG_31_KEYS] as const;
const DEFAULT_DNS: [string, string] = ['1.1.1.1', '1.0.0.1'];

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

export function decodeVpnLink(input: string): DecodeResult {
  const cleaned = input.trim().replace(/^vpn:\/\//i, '').replace(/\s+/g, '');
  if (!cleaned) {
    throw new Error('Paste a vpn:// link or base64url payload.');
  }

  const packed = base64UrlToBytes(cleaned);
  if (packed.length < 5) {
    throw new Error('The vpn:// payload is too short.');
  }

  const originalLength = readUint32Be(packed, 0);
  const payload = packed.slice(4);
  const inflated = inflate(payload);
  const actualLength = inflated.length;
  const warnings: string[] = [];

  if (originalLength !== actualLength) {
    warnings.push(`Length prefix says ${originalLength} bytes, decompressed JSON is ${actualLength} bytes.`);
  }

  const json = JSON.parse(textDecoder.decode(inflated)) as AmneziaConfig;
  const container = findVpnContainer(json);
  const config = configFromAmneziaJson(json, container);

  return { config, json, originalLength, actualLength, warnings, protocol: container?.protocol, container: container?.container };
}

export function encodeVpnLink(config: string, options: EncodeOptions = {}): EncodeResult {
  const parsed = parseAwgConfig(config);
  const peer = parsed.peers[0];
  const privateKey = getRequired(parsed.interface, 'PrivateKey', '[Interface] PrivateKey is required.');
  const serverPublicKey = getRequired(peer, 'PublicKey', '[Peer] PublicKey is required.');
  const endpoint = parseEndpoint(getRequired(peer, 'Endpoint', '[Peer] Endpoint is required.'));
  const protocol = detectConfigProtocol(parsed);
  const protocolVersion = protocol === 'awg' ? inferProtocolVersion(parsed) : undefined;
  const container: VpnContainer = protocol === 'awg' ? 'amnezia-awg' : 'amnezia-wireguard';
  const address = getValue(parsed.interface, 'Address') ?? '';
  const dns = parseDns(getValue(parsed.interface, 'DNS'));
  const allowedIps = splitCsv(getValue(peer, 'AllowedIPs') ?? '0.0.0.0/0, ::/0');
  const mtu = String(options.mtu ?? '1280');
  const description = String(options.description || endpoint.host || 'AWG Config');
  const awgFields = collectAwgFields(parsed.interface);
  const normalizedNativeConfig = normalizeConfigKeys(useDnsPlaceholdersInInterface(config));
  const normalizedConfig = normalizeConfig(normalizedNativeConfig.config);
  const normalizedParsed = parseAwgConfig(normalizedConfig);
  const normalizedPeer = normalizedParsed.peers[0];
  const persistentKeepalive = getValue(normalizedPeer, 'PersistentKeepalive') ?? '25';
  const warnings = [...normalizedNativeConfig.warnings, ...buildConfigWarnings(parsed, protocol, dns, allowedIps)];

  const lastConfig: Record<string, unknown> = {
    allowed_ips: allowedIps,
    client_ip: address,
    client_priv_key: privateKey,
    config: normalizedConfig,
    hostName: endpoint.host,
    mtu,
    persistent_keep_alive: persistentKeepalive,
    port: endpoint.port,
    psk_key: getValue(peer, 'PresharedKey') ?? '',
    server_pub_key: serverPublicKey,
  };

  if (protocol === 'awg') Object.assign(lastConfig, awgFields);

  const protocolConfig: Record<string, unknown> = {
    isThirdPartyConfig: true,
    last_config: JSON.stringify(orderLastConfig(lastConfig, protocol), null, 4),
    port: String(endpoint.port),
    transport_proto: 'udp',
  };

  if (protocol === 'awg') Object.assign(protocolConfig, awgFields);

  const containerObject =
    protocol === 'awg'
      ? { awg: protocolConfig, container }
      : { wireguard: protocolConfig, container };

  const json: AmneziaConfig = {
    containers: [containerObject],
    defaultContainer: container,
    description,
    dns1: dns[0],
    dns2: dns[1],
    hostName: endpoint.host,
    nameOverriddenByUser: true,
  };

  const jsonBytes = textEncoder.encode(JSON.stringify(json));
  const compressed = deflate(jsonBytes);
  const packed = new Uint8Array(4 + compressed.length);
  writeUint32Be(packed, 0, jsonBytes.length);
  packed.set(compressed, 4);

  return {
    link: `vpn://${bytesToBase64Url(packed)}`,
    json,
    parsed,
    protocol,
    protocolVersion,
    container,
    warnings,
  };
}

export function parseAwgConfig(config: string): ParsedAwgConfig {
  const parsed: ParsedAwgConfig = { interface: {}, peers: [], raw: config };
  let section: 'interface' | 'peer' | undefined;
  let currentPeer: Record<string, string> | undefined;

  for (const rawLine of config.replace(/\r\n/g, '\n').split('\n')) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#') || line.startsWith(';')) continue;

    const sectionMatch = line.match(/^\[([^\]]+)]$/);
    if (sectionMatch) {
      const name = sectionMatch[1].trim().toLowerCase();
      if (name === 'interface') {
        section = 'interface';
        currentPeer = undefined;
      } else if (name === 'peer') {
        section = 'peer';
        currentPeer = {};
        parsed.peers.push(currentPeer);
      } else {
        section = undefined;
        currentPeer = undefined;
      }
      continue;
    }

    const eqIndex = line.indexOf('=');
    if (eqIndex === -1 || !section) continue;

    const key = line.slice(0, eqIndex).trim();
    const value = line.slice(eqIndex + 1).trim();
    if (!key) continue;

    if (section === 'interface') parsed.interface[key] = value;
    if (section === 'peer' && currentPeer) currentPeer[key] = value;
  }

  if (!Object.keys(parsed.interface).length) {
    throw new Error('No [Interface] section found.');
  }
  if (!parsed.peers.length) {
    throw new Error('No [Peer] section found.');
  }

  return parsed;
}

export function stringifyAwgConfig(parsed: ParsedAwgConfig): string {
  const peer = parsed.peers[0] ?? {};
  const lines: string[] = ['[Interface]'];

  appendIfPresent(lines, parsed.interface, 'Address');
  appendIfPresent(lines, parsed.interface, 'DNS');
  appendIfPresent(lines, parsed.interface, 'PrivateKey');
  appendIfPresent(lines, parsed.interface, 'ListenPort');
  appendIfPresent(lines, parsed.interface, 'FwMark');
  for (const key of AWG_FIELD_ORDER) appendIfPresent(lines, parsed.interface, key);

  for (const [key, value] of Object.entries(parsed.interface)) {
    if (!hasKey(lines, key) && !equalsAnyKey(key, ['Address', 'DNS', 'PrivateKey', 'ListenPort', 'FwMark', ...AWG_FIELD_ORDER])) {
      lines.push(`${key} = ${value}`);
    }
  }

  lines.push('', '[Peer]');
  appendIfPresent(lines, peer, 'PublicKey');
  appendIfPresent(lines, peer, 'PresharedKey');
  appendIfPresent(lines, peer, 'AllowedIPs');
  appendIfPresent(lines, peer, 'Endpoint');
  appendIfPresent(lines, peer, 'PersistentKeepalive');

  for (const [key, value] of Object.entries(peer)) {
    if (!hasKey(lines, key) && !equalsAnyKey(key, ['PublicKey', 'PresharedKey', 'AllowedIPs', 'Endpoint', 'PersistentKeepalive'])) {
      lines.push(`${key} = ${value}`);
    }
  }

  return `${lines.join('\n')}\n`;
}

export function inferProtocolVersion(parsed: ParsedAwgConfig): AwgProtocolVersion {
  const iface = parsed.interface;
  if (hasAnyNonEmptyConfigKey(iface, AWG_31_KEYS)) return '3.1';
  if (hasAnyNonEmptyConfigKey(iface, AWG_3_KEYS)) return '3';
  if (hasAnyNonEmptyConfigKey(iface, AWG_2_KEYS)) return '2';
  return '1';
}

export function detectConfigProtocol(parsed: ParsedAwgConfig): VpnProtocol {
  return hasAnyNonEmptyConfigKey(parsed.interface, AWG_FIELD_ORDER) ? 'awg' : 'wireguard';
}

export function inferContainer(version: AwgProtocolVersion): AwgContainer {
  return version === '1' ? 'amnezia-awg' : 'amnezia-awg2';
}

export function deriveWireGuardPublicKey(privateKeyBase64: string): string {
  const privateKey = base64ToBytes(privateKeyBase64.trim());
  if (privateKey.length !== 32) {
    throw new Error('WireGuard private key must decode to 32 bytes.');
  }
  return bytesToBase64(x25519.getPublicKey(privateKey));
}

export function detectInputType(input: string): 'vpn' | 'awg' | 'unknown' {
  const trimmed = input.trim();
  if (!trimmed) return 'unknown';
  if (/^vpn:\/\//i.test(trimmed)) return 'vpn';
  if (/\[Interface]\s*[\s\S]*\[Peer]/i.test(trimmed)) return 'awg';
  return 'unknown';
}

function configFromAmneziaJson(json: AmneziaConfig, vpnContainer = findVpnContainer(json)): string {
  const protocolConfig = vpnContainer?.protocolConfig;
  const lastConfig = parseLastConfig(protocolConfig?.last_config);

  if (typeof lastConfig?.config === 'string' && lastConfig.config.trim()) {
    return normalizeConfig(resolveConfigDnsPlaceholders(lastConfig.config, dnsFromRoot(json)));
  }

  if (lastConfig) {
    return stringifyAwgConfig(lastConfigToParsed(lastConfig, json, protocolConfig));
  }

  if (protocolConfig) {
    return stringifyAwgConfig(lastConfigToParsed({}, json, protocolConfig));
  }

  throw new Error('The decoded JSON does not contain a WireGuard or AWG container.');
}

function lastConfigToParsed(
  lastConfig: Record<string, unknown>,
  root: AmneziaConfig,
  awg?: Record<string, unknown>,
): ParsedAwgConfig {
  const interfaceSection: Record<string, string> = {};
  const peer: Record<string, string> = {};
  const dns = dnsFromRoot(root);

  if (typeof lastConfig.client_ip === 'string' && lastConfig.client_ip) {
    interfaceSection.Address = lastConfig.client_ip.includes('/') ? lastConfig.client_ip : `${lastConfig.client_ip}/32`;
  }
  if (dns.length) interfaceSection.DNS = dns.join(', ');
  if (typeof lastConfig.client_priv_key === 'string') interfaceSection.PrivateKey = lastConfig.client_priv_key;

  for (const key of AWG_FIELD_ORDER) {
    const value = lastConfig[key] ?? awg?.[key];
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
      interfaceSection[key] = String(value);
    }
  }

  if (typeof lastConfig.server_pub_key === 'string') peer.PublicKey = lastConfig.server_pub_key;
  if (typeof lastConfig.psk_key === 'string' && lastConfig.psk_key) peer.PresharedKey = lastConfig.psk_key;
  if (Array.isArray(lastConfig.allowed_ips)) peer.AllowedIPs = lastConfig.allowed_ips.join(', ');

  const host = stringValue(lastConfig.hostName) || stringValue(root.hostName);
  const port = stringValue(lastConfig.port) || stringValue(awg?.port);
  if (host && port) peer.Endpoint = `${host}:${port}`;
  if (typeof lastConfig.persistent_keep_alive === 'string' || typeof lastConfig.persistent_keep_alive === 'number') {
    peer.PersistentKeepalive = String(lastConfig.persistent_keep_alive);
  }

  return { interface: interfaceSection, peers: [peer], raw: '' };
}

function findVpnContainer(json: AmneziaConfig):
  | { container?: VpnContainer; protocol: VpnProtocol; protocolConfig: Record<string, unknown> }
  | undefined {
  const containers = json.containers ?? [];
  const preferred = containers.find((item) => item.container === json.defaultContainer && (item.awg || item.wireguard));
  const item = preferred ?? containers.find((candidate) => candidate.awg || candidate.wireguard);
  if (!item) return undefined;
  if (item.awg) return { container: item.container as VpnContainer | undefined, protocol: 'awg', protocolConfig: item.awg };
  if (item.wireguard) return { container: item.container as VpnContainer | undefined, protocol: 'wireguard', protocolConfig: item.wireguard };
  return undefined;
}

function parseLastConfig(value: unknown): Record<string, unknown> | undefined {
  if (typeof value === 'string' && value.trim()) return JSON.parse(value) as Record<string, unknown>;
  if (value && typeof value === 'object' && !Array.isArray(value)) return value as Record<string, unknown>;
  return undefined;
}

function collectAwgFields(iface: Record<string, string>): Record<string, string> {
  const result: Record<string, string> = {};
  for (const key of AWG_FIELD_ORDER) {
    const value = getValue(iface, key);
    if (value !== undefined) result[key] = value;
  }
  return result;
}

function orderLastConfig(lastConfig: Record<string, unknown>, protocol: VpnProtocol): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  if (protocol === 'awg') {
    for (const key of AWG_FIELD_ORDER) {
      if (lastConfig[key] !== undefined) result[key] = lastConfig[key];
    }
  }

  for (const key of [
    'allowed_ips',
    'client_ip',
    'client_priv_key',
    'config',
    'hostName',
    'mtu',
    'persistent_keep_alive',
    'port',
    'psk_key',
    'server_pub_key',
  ]) {
    if (lastConfig[key] !== undefined) result[key] = lastConfig[key];
  }

  return result;
}

function normalizeConfigKeys(config: string): { config: string; warnings: string[] } {
  const warnings = new Set<string>();
  const normalized = config.replace(/\r\n/g, '\n').split('\n').map((line) => {
    const match = line.match(/^(\s*)([^#;\s][^=]*?)(\s*=\s*)(.*)$/);
    if (!match) return line;

    const [, indent, rawKey, separator, value] = match;
    const key = rawKey.trim();
    const canonicalKey = canonicalConfigKey(key);
    if (canonicalKey !== key) {
      warnings.add(`Normalized ${key} to ${canonicalKey}.`);
      return `${indent}${canonicalKey}${separator}${value}`;
    }

    return line;
  }).join('\n');

  return { config: normalized, warnings: [...warnings] };
}

function canonicalConfigKey(key: string): string {
  const knownKeys = [
    'Address',
    'DNS',
    'PrivateKey',
    'ListenPort',
    'FwMark',
    'PublicKey',
    'PresharedKey',
    'AllowedIPs',
    'Endpoint',
    'PersistentKeepalive',
    ...AWG_FIELD_ORDER,
  ];
  return knownKeys.find((candidate) => candidate.toLowerCase() === key.toLowerCase()) ?? key;
}

function buildConfigWarnings(
  parsed: ParsedAwgConfig,
  protocol: VpnProtocol,
  dns: readonly string[],
  allowedIps: readonly string[],
): string[] {
  const warnings: string[] = [];

  if (protocol === 'awg') {
    const missingBase = ['S1', 'S2', 'H1', 'H2', 'H3', 'H4'].filter((key) => getValue(parsed.interface, key) === undefined);
    if (missingBase.length) {
      warnings.push(`AWG parameters detected, but ${missingBase.join(', ')} missing; Android may fail.`);
    }
  }

  if (allowedIps.some((ip) => ip.includes('::'))) {
    warnings.push('IPv6 AllowedIPs detected; Android may fail if the server does not support IPv6.');
  }

  if (dns.some(isPrivateIpv4)) {
    warnings.push('Private DNS detected; Android may fail if that DNS is unreachable through the tunnel.');
  }

  return warnings;
}

function isPrivateIpv4(value: string): boolean {
  const match = value.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!match) return false;
  const [, aRaw, bRaw] = match;
  const a = Number(aRaw);
  const b = Number(bRaw);
  return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}

function parseEndpoint(endpoint: string): { host: string; port: number } {
  const ipv6 = endpoint.match(/^\[([^\]]+)]:(\d+)$/);
  if (ipv6) return { host: ipv6[1], port: Number(ipv6[2]) };

  const index = endpoint.lastIndexOf(':');
  if (index === -1) throw new Error('[Peer] Endpoint must include a port.');

  const host = endpoint.slice(0, index).trim();
  const port = Number(endpoint.slice(index + 1));
  if (!host || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('[Peer] Endpoint must look like host:port.');
  }
  return { host, port };
}

function parseDns(value: string | undefined): [string, string] {
  if (!value) return DEFAULT_DNS;
  const dns = splitCsv(value).map((item) => {
    if (item.toUpperCase() === '$PRIMARY_DNS') return DEFAULT_DNS[0];
    if (item.toUpperCase() === '$SECONDARY_DNS') return DEFAULT_DNS[1];
    return item;
  });
  return [dns[0] || DEFAULT_DNS[0], dns[1] || DEFAULT_DNS[1]];
}

function dnsFromRoot(root: AmneziaConfig): string[] {
  return [root.dns1, root.dns2]
    .filter((value): value is string => typeof value === 'string' && Boolean(value))
    .map((value, index) => resolveDnsPlaceholder(value, index));
}

function resolveConfigDnsPlaceholders(config: string, dns: readonly string[]): string {
  const primary = dns[0] || DEFAULT_DNS[0];
  const secondary = dns[1] || DEFAULT_DNS[1];
  return config
    .replace(/\$PRIMARY_DNS\b/gi, primary)
    .replace(/\$SECONDARY_DNS\b/gi, secondary);
}

function useDnsPlaceholdersInInterface(config: string): string {
  const lines = config.replace(/\r\n/g, '\n').split('\n');
  const interfaceStart = lines.findIndex((line) => /^\s*\[Interface]\s*$/i.test(line));
  if (interfaceStart === -1) return config;

  const nextSectionOffset = lines
    .slice(interfaceStart + 1)
    .findIndex((line) => /^\s*\[[^\]]+]\s*$/.test(line));
  const interfaceEnd = nextSectionOffset === -1 ? lines.length : interfaceStart + 1 + nextSectionOffset;
  const dnsLine = 'DNS = $PRIMARY_DNS, $SECONDARY_DNS';

  for (let index = interfaceStart + 1; index < interfaceEnd; index += 1) {
    if (/^\s*DNS\s*=/i.test(lines[index])) {
      lines[index] = dnsLine;
      return lines.join('\n');
    }
  }

  const addressIndex = lines.findIndex(
    (line, index) => index > interfaceStart && index < interfaceEnd && /^\s*Address\s*=/i.test(line),
  );
  lines.splice(addressIndex === -1 ? interfaceStart + 1 : addressIndex + 1, 0, dnsLine);
  return lines.join('\n');
}

function resolveDnsPlaceholder(value: string, index: number): string {
  if (value.toUpperCase() === '$PRIMARY_DNS') return DEFAULT_DNS[0];
  if (value.toUpperCase() === '$SECONDARY_DNS') return DEFAULT_DNS[1];
  return value || DEFAULT_DNS[index] || '';
}

function splitCsv(value: string): string[] {
  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function inferSubnetAddress(clientIp: string): string {
  const ipv4 = clientIp.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.\d{1,3}$/);
  if (ipv4) return `${ipv4[1]}.${ipv4[2]}.${ipv4[3]}.0`;
  return clientIp;
}

function normalizeConfig(config: string): string {
  const normalized = config.replace(/\r\n/g, '\n').trimEnd();
  return `${normalized}\n`;
}

function getRequired(record: Record<string, string> | undefined, key: string, error: string): string {
  const value = record ? getValue(record, key) : undefined;
  if (!value) throw new Error(error);
  return value;
}

function getValue(record: Record<string, string>, key: string): string | undefined {
  const actualKey = Object.keys(record).find((candidate) => candidate.toLowerCase() === key.toLowerCase());
  return actualKey ? record[actualKey] : undefined;
}

function hasAnyConfigKey(record: Record<string, string>, keys: readonly string[]): boolean {
  return keys.some((key) => getValue(record, key) !== undefined);
}

function hasAnyNonEmptyConfigKey(record: Record<string, string>, keys: readonly string[]): boolean {
  return keys.some((key) => {
    const value = getValue(record, key);
    return value !== undefined && value.trim() !== '';
  });
}

function appendIfPresent(lines: string[], record: Record<string, string>, key: string): void {
  const value = getValue(record, key);
  if (value !== undefined) lines.push(`${key} = ${value}`);
}

function hasKey(lines: string[], key: string): boolean {
  return lines.some((line) => line.toLowerCase().startsWith(`${key.toLowerCase()} =`));
}

function equalsAnyKey(key: string, keys: readonly string[]): boolean {
  return keys.some((candidate) => candidate.toLowerCase() === key.toLowerCase());
}

function stringValue(value: unknown): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number') return String(value);
  return '';
}

function readUint32Be(bytes: Uint8Array, offset: number): number {
  return ((bytes[offset] << 24) | (bytes[offset + 1] << 16) | (bytes[offset + 2] << 8) | bytes[offset + 3]) >>> 0;
}

function writeUint32Be(bytes: Uint8Array, offset: number, value: number): void {
  bytes[offset] = (value >>> 24) & 0xff;
  bytes[offset + 1] = (value >>> 16) & 0xff;
  bytes[offset + 2] = (value >>> 8) & 0xff;
  bytes[offset + 3] = value & 0xff;
}

function base64UrlToBytes(value: string): Uint8Array {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/');
  return base64ToBytes(base64);
}

function base64ToBytes(value: string): Uint8Array {
  const padded = value.padEnd(value.length + ((4 - (value.length % 4)) % 4), '=');
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  return bytesToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let index = 0; index < bytes.length; index += chunkSize) {
    binary += String.fromCharCode(...bytes.slice(index, index + chunkSize));
  }
  return btoa(binary);
}
