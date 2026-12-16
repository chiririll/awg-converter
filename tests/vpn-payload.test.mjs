import assert from 'node:assert/strict';
import test from 'node:test';
import {
  decodeVpnLink,
  decodeVpnLinkPayload,
  encodeVpnLink,
  encodeVpnLinkPayload,
  parseVpnLinkJson,
  decodeWrappedConfig,
  encodeWrappedConfig,
} from '../src/lib/awg-vpn/index.ts';
import { convertInput, convertOutput, inputFormats } from '../src/converter/conversion/index.ts';

const nativeConfig = `[Interface]
PrivateKey = LTZCIyGg7WccIN6BjdCKzov/9EMCJr+/YXVZu5WV2KI=
Address = 10.8.1.3/32
DNS = 1.1.1.1, 1.0.0.1

[Peer]
PublicKey = q7vnypXxjA2k5AkddHfGBQsCx1escs0i0g/7yQ86SCo=
Endpoint = old.example.net:51820
AllowedIPs = 0.0.0.0/0
`;

test('rebuilds a native config link after editing its description and embedded config', () => {
  const source = encodeVpnLink(nativeConfig);
  const { json } = decodeVpnLinkPayload(source.link);
  const wireguard = json.containers[0].wireguard;
  const lastConfig = JSON.parse(wireguard.last_config);
  lastConfig.config = lastConfig.config.replace('old.example.net', 'new.example.net');
  wireguard.last_config = JSON.stringify(lastConfig);
  json.description = '配置 🌍';

  const rebuilt = decodeVpnLink(encodeVpnLinkPayload(json));
  assert.deepEqual(rebuilt.json, json);
  assert.equal(rebuilt.protocol, 'wireguard');
  assert.match(rebuilt.config, /Endpoint = new\.example\.net:51820/);
  assert.equal(rebuilt.originalLength, new TextEncoder().encode(JSON.stringify(json)).length);
  assert.deepEqual(rebuilt.warnings, []);
  assert.match(decodeVpnLink(source.link).config, /Endpoint = old\.example\.net:51820/);
});

test('preserves AWG version detection and exports structured fields without native config text', () => {
  const config = nativeConfig.replace('[Peer]', 's3 = 14\nDisableCookies = true\n\n[Peer]');
  const { json, protocol, protocolVersion, warnings } = encodeVpnLink(config);
  const awg = json.containers[0].awg;
  const lastConfig = JSON.parse(awg.last_config);

  assert.equal(protocol, 'awg');
  assert.equal(protocolVersion, '3.1');
  assert.ok(warnings.includes('Normalized s3 to S3.'));
  assert.deepEqual(Object.keys(lastConfig).slice(0, 2), ['S3', 'DisableCookies']);
  assert.match(lastConfig.config, /DNS = \$PRIMARY_DNS, \$SECONDARY_DNS/);
  delete lastConfig.config;
  awg.last_config = JSON.stringify(lastConfig);

  const decoded = decodeVpnLink(encodeVpnLinkPayload(json));
  assert.match(decoded.config, /DNS = 1\.1\.1\.1, 1\.0\.0\.1/);
  assert.match(decoded.config, /S3 = 14\nDisableCookies = true/);
  assert.match(decoded.config, /Endpoint = old\.example\.net:51820/);
});

test('round trips unknown containers and extra fields without requiring a native export', () => {
  const json = { containers: [{ container: 'unknown-protocol', settings: ['hello', 42] }], extra: { enabled: false } };
  const link = encodeVpnLinkPayload(json);
  assert.deepEqual(decodeVpnLinkPayload(link).json, json);
  assert.throws(() => decodeVpnLink(link), /does not contain a WireGuard or AWG container/);
});

test('exposes a payload even when its last_config JSON needs repair', () => {
  const json = { containers: [{ wireguard: { last_config: '{' } }] };
  const link = encodeVpnLinkPayload(json);
  assert.deepEqual(decodeVpnLinkPayload(link).json, json);
  assert.throws(() => decodeVpnLink(link), /last_config field contains invalid JSON/);
});

test('rejects malformed JSON and non-object roots', () => {
  assert.throws(() => parseVpnLinkJson('{'), SyntaxError);
  for (const value of ['null', '[]', 'false', '1', '"vpn"']) {
    assert.throws(() => parseVpnLinkJson(value), /must be a JSON object/);
  }
});

const options = { mtu: '', description: '' };

test('detects Base64 config links and preserves native text on export', () => {
  const config = `# Example 🌍\r\n${nativeConfig.trimEnd().replaceAll('\n', '\r\n')}`;
  const base64 = Buffer.from(config).toString('base64');
  for (const link of [`vpn://${base64}`, base64, encodeWrappedConfig(config), `VPN://${base64.slice(0, 15)}\n${base64.slice(15)}`]) {
    const { source, format, error } = convertInput(link, 'auto', options);
    assert.equal(error, undefined);
    assert.equal(format, 'wrapped');
    assert.deepEqual(convertOutput(source, 'auto', format), { format: 'config', text: config });
    assert.equal(decodeWrappedConfig(convertOutput(source, 'wrapped', format).text), config);
    assert.match(decodeVpnLink(convertOutput(source, 'amnezia', format).text).config, /Endpoint = old\.example\.net:51820/);
  }
});

test('keeps native export available when the native profile cannot be packed', () => {
  const config = nativeConfig.replace(/^Endpoint.*\n/m, '');
  const { source, format } = convertInput(encodeWrappedConfig(config), 'wrapped', options);
  assert.equal(convertOutput(source, 'config', format).text, config);
  assert.match(convertOutput(source, 'amnezia', format).error, /Endpoint is required/);
});

test('creates a custom Amnezia link from JSON without requiring a native export', () => {
  const json = { description: 'My custom link', extra: { enabled: true } };
  for (const selection of ['auto', 'json']) {
    const { source, format } = convertInput(JSON.stringify(json), selection, options);
    assert.equal(format, 'json');
    const output = convertOutput(source, 'auto', format);
    assert.equal(output.format, 'amnezia');
    assert.deepEqual(decodeVpnLinkPayload(output.text).json, json);
    const imported = convertInput(output.text, 'auto', options);
    assert.equal(imported.format, 'amnezia');
    assert.deepEqual(convertOutput(imported.source, 'auto', imported.format), output);
    assert.match(convertOutput(source, 'config', format).error, /does not contain/);
  }
});

test('loads valid examples and rejects mismatched or malformed formats', () => {
  for (const [format, codec] of Object.entries(inputFormats)) {
    assert.equal(convertInput(codec.example(), format, options).error, undefined);
    assert.equal(convertInput(codec.example(), 'auto', options).format, format);
  }
  assert.ok(convertInput(inputFormats.wrapped.example(), 'amnezia', options).error);
  assert.ok(convertInput(inputFormats.amnezia.example(), 'wrapped', options).error);
  assert.ok(convertInput('vpn://???', 'auto', options).error);
  assert.ok(convertInput('[1,2]', 'json', options).error);
});
