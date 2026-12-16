import { deflate, inflate } from 'pako';
import { base64UrlToBytes, bytesToBase64Url, cleanVpnLink } from '../base64.ts';
import type { AmneziaConfig, VpnLinkPayload } from '../types.ts';

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();
const lengthPrefixSize = 4;

export function decodeVpnLinkPayload(input: string): VpnLinkPayload {
  const cleaned = cleanVpnLink(input);
  if (!cleaned) {
    throw new Error('Paste a vpn:// link or base64url payload.');
  }

  const packed = base64UrlToBytes(cleaned);
  if (packed.length <= lengthPrefixSize) {
    throw new Error('The vpn:// payload is too short.');
  }

  const originalLength = new DataView(packed.buffer, packed.byteOffset).getUint32(0);
  const inflated = inflate(packed.subarray(lengthPrefixSize));
  const actualLength = inflated.length;
  const warnings: string[] = [];

  if (originalLength !== actualLength) {
    warnings.push(`Length prefix says ${originalLength} bytes, decompressed JSON is ${actualLength} bytes.`);
  }

  const json = parseVpnLinkJson(textDecoder.decode(inflated));
  return { json, originalLength, actualLength, warnings };
}

export function parseVpnLinkJson(text: string): AmneziaConfig {
  const json: unknown = JSON.parse(text);
  if (!json || typeof json !== 'object' || Array.isArray(json)) {
    throw new Error('The link payload must be a JSON object.');
  }
  return json as AmneziaConfig;
}

export function encodeVpnLinkPayload(json: AmneziaConfig): string {
  const jsonBytes = textEncoder.encode(JSON.stringify(json));
  const compressed = deflate(jsonBytes);
  const packed = new Uint8Array(lengthPrefixSize + compressed.length);
  new DataView(packed.buffer).setUint32(0, jsonBytes.length);
  packed.set(compressed, lengthPrefixSize);
  return `vpn://${bytesToBase64Url(packed)}`;
}
