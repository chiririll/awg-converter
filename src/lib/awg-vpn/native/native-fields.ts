import type { AwgContainer, AwgProtocolVersion, ParsedAwgConfig, VpnProtocol } from "../types.ts";

const AWG_BASE_KEYS = [
  "Jc",
  "Jmin",
  "Jmax",
  "S1",
  "S2",
  "H1",
  "H2",
  "H3",
  "H4",
] as const;
const AWG_2_KEYS = ["S3", "S4", "I1", "I2", "I3", "I4", "I5"] as const;
const AWG_3_KEYS = [
  "HeaderProtectionKey",
  "ContentPaddingAddition",
  "RekeyAfterTime",
  "RekeyTimeout",
  "RejectAfterTime",
  "KeepaliveTimeout",
  "MaxHandshakeAttempts",
] as const;
const AWG_31_KEYS = ["RandomTrailers", "DisableCookies"] as const;
export const AWG_FIELD_ORDER = [
  ...AWG_BASE_KEYS,
  ...AWG_2_KEYS,
  ...AWG_3_KEYS,
  ...AWG_31_KEYS,
] as const;
export const INTERFACE_KEYS = [
  "Address",
  "DNS",
  "PrivateKey",
  "ListenPort",
  "FwMark",
  ...AWG_FIELD_ORDER,
];
export const PEER_KEYS = [
  "PublicKey",
  "PresharedKey",
  "AllowedIPs",
  "Endpoint",
  "PersistentKeepalive",
];
export const CANONICAL_KEYS = new Map(
  [...INTERFACE_KEYS, ...PEER_KEYS].map((key) => [key.toLowerCase(), key]),
);

export function inferProtocolVersion(
  parsed: ParsedAwgConfig,
): AwgProtocolVersion {
  const iface = parsed.interface;
  if (hasAnyNonEmptyConfigKey(iface, AWG_31_KEYS)) return "3.1";
  if (hasAnyNonEmptyConfigKey(iface, AWG_3_KEYS)) return "3";
  if (hasAnyNonEmptyConfigKey(iface, AWG_2_KEYS)) return "2";
  return "1";
}

export function detectConfigProtocol(parsed: ParsedAwgConfig): VpnProtocol {
  return hasAnyNonEmptyConfigKey(parsed.interface, AWG_FIELD_ORDER)
    ? "awg"
    : "wireguard";
}

export function inferContainer(version: AwgProtocolVersion): AwgContainer {
  return version === "1" ? "amnezia-awg" : "amnezia-awg2";
}

export function getRequired(
  record: Record<string, string> | undefined,
  key: string,
  error: string,
): string {
  const value = record ? getValue(record, key) : undefined;
  if (!value) throw new Error(error);
  return value;
}

export function getValue(
  record: Record<string, string>,
  key: string,
): string | undefined {
  const actualKey = Object.keys(record).find(
    (candidate) => candidate.toLowerCase() === key.toLowerCase(),
  );
  return actualKey ? record[actualKey] : undefined;
}

function hasAnyNonEmptyConfigKey(
  record: Record<string, string>,
  keys: readonly string[],
): boolean {
  return keys.some((key) => {
    const value = getValue(record, key);
    return value !== undefined && value.trim() !== "";
  });
}
