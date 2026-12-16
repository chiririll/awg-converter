import type { AmneziaConfig } from '../types.ts';

export const DEFAULT_DNS: [string, string] = ['1.1.1.1', '1.0.0.1'];

export function dnsFromRoot(root: AmneziaConfig): string[] {
  return [root.dns1, root.dns2]
    .filter((value): value is string => typeof value === 'string' && Boolean(value))
    .map((value, index) => resolveDnsPlaceholder(value, index));
}

export function resolveConfigDnsPlaceholders(config: string, dns: readonly string[]): string {
  const primary = dns[0] || DEFAULT_DNS[0];
  const secondary = dns[1] || DEFAULT_DNS[1];
  return config
    .replace(/\$PRIMARY_DNS\b/gi, primary)
    .replace(/\$SECONDARY_DNS\b/gi, secondary);
}

export function useDnsPlaceholdersInInterface(config: string): string {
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
