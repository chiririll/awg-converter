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

export interface VpnLinkPayload {
  json: AmneziaConfig;
  originalLength: number;
  actualLength: number;
  warnings: string[];
}

export interface DecodeResult extends VpnLinkPayload {
  config: string;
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
