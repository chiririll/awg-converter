import type { AmneziaConfig } from '../../lib/awg-vpn/types.ts';

const gatewayServices = ['amnezia-free', 'amnezia-premium', 'external-premium'];

function string(value: unknown) {
  return typeof value === 'string' ? value : '';
}

function apiConfig(json: AmneziaConfig): Record<string, unknown> | undefined {
  const value = json.api_config;
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
}

export function isSubscription(json: AmneziaConfig): boolean {
  return (json.configVersion === 1 || json.configVersion === 2)
    && gatewayServices.includes(string(apiConfig(json)?.service_type));
}

export function isFullAccess(json: AmneziaConfig): boolean {
  return !!(json.userName || json.password);
}


export function profileName(json: AmneziaConfig): string {
  return (isSubscription(json) ? string(json.name) : '') || string(json.description) || string(json.hostName);
}

export function countryEmoji(code: string): string {
  return /^[A-Z]{2}$/.test(code) ? String.fromCodePoint(...Array.from(code, (letter) => letter.charCodeAt(0) + 127397)) : '';
}

export function editPresentation(json: AmneziaConfig, name: string | undefined, flag: string | null): AmneziaConfig {
  if (name === undefined && !flag) return json;
  const decorated = [countryEmoji(flag ?? ''), name ?? profileName(json)].filter(Boolean).join(' ');
  return isSubscription(json) ? { ...json, name: decorated } : { ...json, description: decorated };
}
