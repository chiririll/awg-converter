# AWG VPN Converter

A browser-only SPA for converting AmneziaWG native configs to Amnezia `vpn://` links and converting links back to native config files.

## Features

- Converts AWG native config files to `vpn://` links.
- Converts `vpn://` links back to native AWG config.
- Accepts pasted text or uploaded `.conf` / `.txt` files.
- Runs fully in the browser; configs are not uploaded anywhere.
- Automatically follows light/dark system theme, with manual override.
- Infers AWG protocol versions:
  - AWG 2.0: `S3`, `S4`, `I1`-`I5`
  - AWG 3.0: `HeaderProtectionKey`, `ContentPaddingAddition`, `RekeyAfterTime`, `RekeyTimeout`, `RejectAfterTime`, `KeepaliveTimeout`, `MaxHandshakeAttempts`
  - AWG 3.1: `RandomTrailers`, `DisableCookies`
- Derives the WireGuard/X25519 public key from `[Interface] PrivateKey` when generating links.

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

## Development

```bash
npm install
npm run dev
```

## Build

```bash
npm run build
```

The app uses Vite with `base: './'`, so the generated `dist/` folder works under a GitHub Pages project path.

## GitHub Pages

The workflow in `.github/workflows/deploy.yml` builds the app and deploys `dist/` to GitHub Pages on pushes to `main`.

In the repository settings, set Pages source to **GitHub Actions**.
