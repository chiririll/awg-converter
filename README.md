# AWG VPN Converter

A browser-only SPA for converting AmneziaWG native configs to Amnezia `vpn://` links and converting links back to native config files.

## Features

- Converts between native AWG / WireGuard configs, compressed Amnezia `vpn://` links, Base64-wrapped native `vpn://` links, and JSON payloads where supported.
- Builds custom Amnezia links directly from JSON objects. Client support for individual settings is not validated.
- Edits the JSON embedded in imported or generated links and rebuilds a new link without changing the original input.
- Accepts pasted text or dropped `.conf`, `.txt`, and `.json` files. **E** loads an example for the selected input format.
- Runs fully in the browser; configs are not uploaded anywhere.
- The theme button cycles through system (**A**), light, and dark modes.
- Infers AWG protocol versions:
  - AWG 2.0: `S3`, `S4`, `I1`-`I5`
  - AWG 3.0: `HeaderProtectionKey`, `ContentPaddingAddition`, `RekeyAfterTime`, `RekeyTimeout`, `RejectAfterTime`, `KeepaliveTimeout`, `MaxHandshakeAttempts`
  - AWG 3.1: `RandomTrailers`, `DisableCookies`
- Derives the WireGuard/X25519 public key from `[Interface] PrivateKey` when generating links.

## Building a custom link

Select **JSON payload** as the input format and paste an Amnezia JSON object. Select **Amnezia link** as the output, then use **C** to copy it or **D** to download it. For a working starting point, select **JSON payload** and press **E** to load an example.

## Editing a link

1. Paste a `vpn://` link or load a config file into **Input**.
2. Open **Edit embedded JSON**. To edit a JSON-encoded `last_config` without escaping it by hand, select it under **Edit a nested field**.
3. Select **Rebuild VPN link**, then copy or download it from **Output**. Use **Reset to source** to restore the original payload.

The editor checks JSON syntax, not whether every setting is supported by the Amnezia client. If a payload contains both structured `last_config` fields and an embedded `last_config.config` string, the native export uses that string. Update it too if you want those changes reflected in the native config. Changing the source input or conversion options clears editor changes.

## Library

The converter is implemented as reusable TypeScript code in `src/lib/awg-vpn`.

```ts
import { decodeVpnLink, encodeVpnLink } from './lib/awg-vpn';

const encoded = encodeVpnLink(nativeConfig, {
  mtu: 1376,
  description: 'Germany',
});

const decoded = decodeVpnLink(encoded.link);
```

Use `decodeVpnLinkPayload`, `parseVpnLinkJson`, and `encodeVpnLinkPayload` to edit link JSON independently of native export. For links that wrap plain native text rather than compressed JSON, use `decodeWrappedConfig` and `encodeWrappedConfig`.

## Development

Add input and output codecs in `src/converter/conversion/formats.ts`. Input codecs define how to detect, read, and demonstrate a format; output codecs define how to render and name it. `src/converter/conversion/index.ts` coordinates the codecs through a shared native config and/or Amnezia payload rather than converting every pair of formats separately.

```bash
npm install
npm run dev
```

Run the payload tests with `npm test` (Node.js 22.18+).

## Build

```bash
npm run build
```

The app uses Vite with `base: './'`, so the generated `dist/` folder works under a GitHub Pages project path.

## GitHub Pages

The workflow in `.github/workflows/deploy.yml` builds the app and deploys `dist/` to GitHub Pages on pushes to `main`.

In the repository settings, set Pages source to **GitHub Actions**.
