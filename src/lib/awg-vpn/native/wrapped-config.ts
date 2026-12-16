import { base64UrlToBytes, bytesToBase64Url, cleanVpnLink } from '../base64.ts';
import { parseAwgConfig } from './native-config.ts';

/** A plain native config wrapped in Base64, not an Amnezia JSON payload. */
export function decodeWrappedConfig(input: string): string {
  const bytes = base64UrlToBytes(cleanVpnLink(input));
  const config = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  parseAwgConfig(config);
  return config;
}

export function encodeWrappedConfig(config: string): string {
  parseAwgConfig(config);
  return `vpn://${bytesToBase64Url(new TextEncoder().encode(config))}`;
}
