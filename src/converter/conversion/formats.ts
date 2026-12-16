import {
  decodeVpnLinkPayload,
  decodeWrappedConfig,
  encodeVpnLink,
  encodeVpnLinkPayload,
  encodeWrappedConfig,
  nativeConfigFromPayload,
  parseAwgConfig,
  parseVpnLinkJson,
  type AmneziaConfig,
} from '../../lib/awg-vpn/index.ts';
import { cleanVpnLink } from '../../lib/awg-vpn/base64.ts';
import { errorMessage } from './conversion-errors.ts';
import { exampleConfig } from './example-config.ts';

export type LinkOptions = { mtu: string; description: string };
export type Payload = { json: AmneziaConfig; link: string };
export type SourceResult = {
  native?: string;
  payload?: Payload;
  payloadError?: string;
  warnings: string[];
};

type ReadInput = (input: string, options: LinkOptions) => SourceResult;
type InputCodec = {
  label: string;
  placeholder: string;
  read: ReadInput;
  probe: (input: string, options: LinkOptions) => SourceResult | undefined;
  autoOutput: readonly [OutputFormat, ...OutputFormat[]];
  example: () => string;
};

const formatLabels = {
  config: 'Native config',
  json: 'JSON payload',
  wrapped: 'Base64 config link',
  amnezia: 'Amnezia link',
};

// Probe order matters: a Base64 config link shares its URL syntax with Amnezia links.
export const inputFormats = {
  config: {
    label: formatLabels.config, placeholder: '[Interface]…',
    read: fromNative,
    probe: (input, options) => /^\s*\[Interface\]\s*$/im.test(input) ? fromNative(input, options) : undefined,
    autoOutput: ['amnezia'],
    example: () => exampleConfig,
  },
  json: {
    label: formatLabels.json, placeholder: '{ "containers": […] }',
    read: readJson,
    probe: (input) => /^(?:\{|\[)/.test(input.trimStart()) ? readJson(input) : undefined,
    autoOutput: ['amnezia'],
    example: () => JSON.stringify(encodeVpnLink(exampleConfig).json, null, 2),
  },
  wrapped: {
    label: formatLabels.wrapped, placeholder: 'vpn://… (Base64 native config)',
    read: (input, options) => fromNative(decodeWrappedConfig(input), options),
    probe: (input, options) => {
      if (!looksLikeLink(input)) return;
      let native: string;
      try { native = decodeWrappedConfig(input); } catch { return; }
      return fromNative(native, options);
    },
    autoOutput: ['config'],
    example: () => encodeWrappedConfig(exampleConfig),
  },
  amnezia: {
    label: formatLabels.amnezia, placeholder: 'vpn://… (compressed JSON)',
    read: readAmnezia,
    probe: (input) => looksLikeLink(input) ? readAmnezia(input) : undefined,
    autoOutput: ['config', 'amnezia'],
    example: () => encodeVpnLink(exampleConfig).link,
  },
} satisfies Record<string, InputCodec>;

export type InputFormat = 'auto' | keyof typeof inputFormats;

type OutputCodec = { label: string; filename: string; write: (source: SourceResult) => string };

export const outputFormats = {
  config: { label: formatLabels.config, filename: 'awg.conf', write: getNativeConfig },
  amnezia: { label: formatLabels.amnezia, filename: 'awg-config.vpn.txt', write: (source) => getPayload(source).link },
  wrapped: { label: formatLabels.wrapped, filename: 'awg-config.base64.txt', write: (source) => encodeWrappedConfig(getNativeConfig(source)) },
  json: { label: formatLabels.json, filename: 'awg-config.json', write: (source) => JSON.stringify(getPayload(source).json, null, 2) },
} satisfies Record<string, OutputCodec>;

export type OutputFormat = keyof typeof outputFormats;
export type OutputSelection = 'auto' | OutputFormat;

function fromNative(native: string, options: LinkOptions): SourceResult {
  parseAwgConfig(native);
  const source: SourceResult = { native, warnings: [] };
  try {
    const { json, link, warnings } = encodeVpnLink(native, {
      mtu: options.mtu.trim() || undefined,
      description: options.description.trim() || undefined,
    });
    return { ...source, payload: { json, link }, warnings };
  } catch (error) {
    return { ...source, payloadError: errorMessage(error, 'Unable to create an Amnezia payload.') };
  }
}

function getPayload(source: SourceResult): Payload {
  if (!source.payload) throw new Error(source.payloadError ?? 'No Amnezia payload is available.');
  return source.payload;
}

function getNativeConfig(source: SourceResult): string {
  return source.native ?? nativeConfigFromPayload(getPayload(source).json).config;
}

function looksLikeLink(input: string): boolean {
  return /^vpn:\/\//i.test(input.trimStart()) || /^[A-Za-z0-9+/_-]+={0,2}$/.test(cleanVpnLink(input));
}

function readAmnezia(input: string): SourceResult {
  const { json, warnings } = decodeVpnLinkPayload(input);
  return { payload: { json, link: `vpn://${cleanVpnLink(input)}` }, warnings };
}

function readJson(input: string): SourceResult {
  const json = parseVpnLinkJson(input);
  return { payload: { json, link: encodeVpnLinkPayload(json) }, warnings: [] };
}
