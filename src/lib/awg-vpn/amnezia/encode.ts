import { DEFAULT_DNS, useDnsPlaceholdersInInterface } from './dns.ts';
import { AWG_FIELD_ORDER, detectConfigProtocol, getRequired, getValue, inferProtocolVersion, normalizeConfig, normalizeConfigKeys, parseAwgConfig } from '../native/native-config.ts';
import { encodeVpnLinkPayload } from './payload.ts';
import type { AmneziaConfig, EncodeOptions, EncodeResult, ParsedAwgConfig, VpnContainer, VpnProtocol } from '../types.ts';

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
  const awgFields = protocol === 'awg' ? collectAwgFields(parsed.interface) : {};
  const normalizedNativeConfig = normalizeConfigKeys(useDnsPlaceholdersInInterface(config));
  const normalizedConfig = normalizeConfig(normalizedNativeConfig.config);
  const normalizedParsed = parseAwgConfig(normalizedConfig);
  const normalizedPeer = normalizedParsed.peers[0];
  const persistentKeepalive = getValue(normalizedPeer, 'PersistentKeepalive') ?? '25';
  const warnings = [...normalizedNativeConfig.warnings, ...buildConfigWarnings(parsed, protocol, dns, allowedIps)];

  const lastConfig = {
    ...awgFields,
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

  const protocolConfig = {
    isThirdPartyConfig: true,
    last_config: JSON.stringify(lastConfig, null, 4),
    port: String(endpoint.port),
    transport_proto: 'udp',
    ...awgFields,
  };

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

  return {
    link: encodeVpnLinkPayload(json),
    json,
    parsed,
    protocol,
    protocolVersion,
    container,
    warnings,
  };
}

function collectAwgFields(iface: Record<string, string>): Record<string, string> {
  const result: Record<string, string> = {};
  for (const key of AWG_FIELD_ORDER) {
    const value = getValue(iface, key);
    if (value !== undefined) result[key] = value;
  }
  return result;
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

function splitCsv(value: string): string[] {
  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}
