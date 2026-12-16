import { CANONICAL_KEYS, getValue, INTERFACE_KEYS, PEER_KEYS } from "./native-fields.ts";
import type { ParsedAwgConfig } from "../types.ts";

export {
  AWG_FIELD_ORDER,
  detectConfigProtocol,
  getRequired,
  getValue,
  inferContainer,
  inferProtocolVersion,
} from "./native-fields.ts";
export { deriveWireGuardPublicKey } from "./wireguard-key.ts";

export function parseAwgConfig(config: string): ParsedAwgConfig {
  const parsed: ParsedAwgConfig = { interface: {}, peers: [], raw: config };
  let section: "interface" | "peer" | undefined;
  let currentPeer: Record<string, string> | undefined;

  for (const rawLine of config.replace(/\r\n/g, "\n").split("\n")) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#") || line.startsWith(";")) continue;

    const sectionMatch = line.match(/^\[([^\]]+)]$/);
    if (sectionMatch) {
      const name = sectionMatch[1].trim().toLowerCase();
      if (name === "interface") {
        section = "interface";
        currentPeer = undefined;
      } else if (name === "peer") {
        section = "peer";
        currentPeer = {};
        parsed.peers.push(currentPeer);
      } else {
        section = undefined;
        currentPeer = undefined;
      }
      continue;
    }

    const eqIndex = line.indexOf("=");
    if (eqIndex === -1 || !section) continue;

    const key = line.slice(0, eqIndex).trim();
    const value = line.slice(eqIndex + 1).trim();
    if (!key) continue;

    if (section === "interface") parsed.interface[key] = value;
    if (section === "peer" && currentPeer) currentPeer[key] = value;
  }

  if (!Object.keys(parsed.interface).length) {
    throw new Error("No [Interface] section found.");
  }
  if (!parsed.peers.length) {
    throw new Error("No [Peer] section found.");
  }

  return parsed;
}

export function stringifyAwgConfig(parsed: ParsedAwgConfig): string {
  const lines = ["[Interface]"];
  appendConfigFields(lines, parsed.interface, INTERFACE_KEYS);
  lines.push("", "[Peer]");
  appendConfigFields(lines, parsed.peers[0] ?? {}, PEER_KEYS);
  return `${lines.join("\n")}\n`;
}

function appendConfigFields(
  lines: string[],
  fields: Record<string, string>,
  orderedKeys: string[],
) {
  for (const key of orderedKeys) {
    const value = getValue(fields, key);
    if (value !== undefined) lines.push(`${key} = ${value}`);
  }

  for (const [key, value] of Object.entries(fields)) {
    const lowerKey = key.toLowerCase();
    if (orderedKeys.some((known) => known.toLowerCase() === lowerKey)) continue;
    if (!lines.some((line) => line.toLowerCase().startsWith(`${lowerKey} =`)))
      lines.push(`${key} = ${value}`);
  }
}

export function detectInputType(input: string): "vpn" | "awg" | "unknown" {
  const trimmed = input.trim();
  if (!trimmed) return "unknown";
  if (/^vpn:\/\//i.test(trimmed)) return "vpn";
  if (/\[Interface]\s*[\s\S]*\[Peer]/i.test(trimmed)) return "awg";
  return "unknown";
}

export function normalizeConfigKeys(config: string): {
  config: string;
  warnings: string[];
} {
  const warnings = new Set<string>();
  const normalized = config
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((line) => {
      const match = line.match(/^(\s*)([^#;\s][^=]*?)(\s*=\s*)(.*)$/);
      if (!match) return line;

      const [, indent, rawKey, separator, value] = match;
      const key = rawKey.trim();
      const canonicalKey = CANONICAL_KEYS.get(key.toLowerCase()) ?? key;
      if (canonicalKey !== key) {
        warnings.add(`Normalized ${key} to ${canonicalKey}.`);
        return `${indent}${canonicalKey}${separator}${value}`;
      }

      return line;
    })
    .join("\n");

  return { config: normalized, warnings: [...warnings] };
}

export function normalizeConfig(config: string): string {
  const normalized = config.replace(/\r\n/g, "\n").trimEnd();
  return `${normalized}\n`;
}
