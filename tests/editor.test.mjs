import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QRCodeSVG } from 'qrcode.react';
import { inputFormats } from '../src/converter/conversion/index.ts';
import { editPresentation, isSubscription, profileName } from '../src/converter/conversion/presentation.ts';
import { amneziaQrFrames, amneziaSingleQr } from '../src/converter/conversion/qr.ts';
import { decodeVpnLinkPayload, encodeVpnLink, encodeVpnLinkPayload, nativeConfigFromPayload } from '../src/lib/awg-vpn/index.ts';

const source = encodeVpnLink(inputFormats.config.example());

test('normal presentation edits preserve the AWG native config and unknown metadata', () => {
  const json = { ...source.json, extra: { enabled: true } };
  assert.equal(editPresentation(json, undefined, null), json);
  const named = editPresentation(json, 'Home', 'DE');
  assert.equal(profileName(named), '🇩🇪 Home');
  assert.deepEqual({ ...named, description: json.description }, json);
  assert.equal(nativeConfigFromPayload(named).config, nativeConfigFromPayload(json).config);
});

test('renaming an existing subscription leaves its gateway metadata untouched', () => {
  const json = {
    configVersion: 2, name: 'Original', description: 'Original description',
    api_config: { service_type: 'external-premium', server_country_code: 'NL' },
  };
  const edited = editPresentation(json, 'Renamed', 'DE');
  assert.equal(isSubscription(edited), true);
  assert.equal(profileName(edited), '🇩🇪 Renamed');
  assert.deepEqual(edited, { ...json, name: '🇩🇪 Renamed' });
});

test('single QR stores the same compressed link body without a URL prefix or QR wrapper', () => {
  const payload = amneziaSingleQr(source.link);
  assert.equal(payload, source.link.slice(6));
  assert.deepEqual(decodeVpnLinkPayload(payload).json, source.json);
  const padded = Buffer.from(payload, 'base64url').toString('base64');
  assert.equal(amneziaSingleQr(`vpn://${padded}`), payload);
});

test('single QR renders near the byte-mode limit and falls back above it', () => {
  const nearLimit = Buffer.alloc(2214, 0xff).toString('base64url');
  const payload = amneziaSingleQr(`vpn://${nearLimit}`);
  assert.equal(payload, nearLimit);
  assert.match(renderToStaticMarkup(createElement(QRCodeSVG, { value: payload, level: 'L' })), /<svg[^>]+viewBox=/);
  const tooLarge = `vpn://${Buffer.alloc(2215, 0xff).toString('base64url')}`;
  assert.equal(amneziaSingleQr(tooLarge), undefined);
  assert.equal(amneziaQrFrames(tooLarge).length, 3);
});

test('QR frames carry Amnezia magic, zero-based indices, byte lengths, and the original compressed bytes', () => {
  const extra = Array.from({ length: 1500 }, (_, index) => `${index * 1314137}`).join(':');
  for (const link of [encodeVpnLinkPayload({ containers: [] }), encodeVpnLinkPayload({ ...source.json, extra })]) {
    const expected = Buffer.from(link.slice(6), 'base64url');
    const frames = amneziaQrFrames(link);
    assert.equal(frames.length, Math.ceil(expected.length / 850));
    const decoded = frames.map((frame, index) => {
      const bytes = Buffer.from(frame, 'base64url');
      assert.equal(bytes.readUInt16BE(0), 1984);
      assert.equal(bytes[2], frames.length);
      assert.equal(bytes[3], index);
      assert.equal(bytes.readUInt32BE(4), Math.min(850, expected.length - index * 850));
      return bytes.subarray(8);
    });
    assert.deepEqual(Buffer.concat(decoded), expected);
    assert.match(renderToStaticMarkup(createElement(QRCodeSVG, { value: frames[0], level: 'L', marginSize: 4 })), /<svg[^>]+viewBox=/);
  }
});

test('does not offer an empty native export for a server-only container', () => {
  assert.throws(() => nativeConfigFromPayload({ containers: [{ awg: {} }] }), /does not include.*client config/);
});

test('rejects more QR frames than the Amnezia count field can hold', () => {
  const oversized = Buffer.alloc(255 * 850 + 1).toString('base64url');
  assert.throws(() => amneziaQrFrames(`vpn://${oversized}`), /Copy the link instead/);
});
