import { dnsFromRoot, resolveConfigDnsPlaceholders } from './dns.ts';
import { AWG_FIELD_ORDER, normalizeConfig, stringifyAwgConfig } from '../native/native-config.ts';
import { decodeVpnLinkPayload } from './payload.ts';
import type { AmneziaConfig, DecodeResult, ParsedAwgConfig, VpnContainer, VpnProtocol } from '../types.ts';

export function nativeConfigFromPayload(json: AmneziaConfig): Pick<DecodeResult, 'config' | 'protocol' | 'container'> {
  const match = findVpnContainer(json);
  if (!match) throw new Error('The decoded JSON does not contain a WireGuard or AWG container.');

  const { protocol, protocolConfig, container } = match;
  const lastConfig = parseLastConfig(protocolConfig.last_config);
  if (!lastConfig || !Object.keys(lastConfig).length) {
    throw new Error('This profile does not include an AWG or WireGuard client config to export.');
  }
  const embeddedConfig = lastConfig.config;
  const config = typeof embeddedConfig === 'string' && embeddedConfig.trim()
    ? normalizeConfig(resolveConfigDnsPlaceholders(embeddedConfig, dnsFromRoot(json)))
    : stringifyAwgConfig(lastConfigToParsed(lastConfig, json, protocolConfig));
  return { config, protocol, container };
}

export function decodeVpnLink(input: string): DecodeResult {
  const payload = decodeVpnLinkPayload(input);
  return { ...payload, ...nativeConfigFromPayload(payload.json) };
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
  if (!Array.isArray(json.containers)) return undefined;
  const supported = json.containers.filter((item) => isRecord(item) && (isRecord(item.awg) || isRecord(item.wireguard)));
  const item = supported.find((candidate) => candidate.container === json.defaultContainer) ?? supported[0];
  if (!item) return undefined;
  const container = typeof item.container === 'string' ? item.container as VpnContainer : undefined;
  if (isRecord(item.awg)) return { container, protocol: 'awg', protocolConfig: item.awg };
  if (isRecord(item.wireguard)) return { container, protocol: 'wireguard', protocolConfig: item.wireguard };
  return undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function parseLastConfig(value: unknown): Record<string, unknown> | undefined {
  if (typeof value === 'string' && value.trim()) {
    try {
      const parsed: unknown = JSON.parse(value);
      if (isRecord(parsed)) return parsed;
    } catch {
      throw new Error('The embedded last_config field contains invalid JSON.');
    }
    throw new Error('The embedded last_config field must contain a JSON object.');
  }
  if (isRecord(value)) return value;
  return undefined;
}

function stringValue(value: unknown): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number') return String(value);
  return '';
}
