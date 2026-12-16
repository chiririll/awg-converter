# Amnezia Link Studio

A browser-only editor for AmneziaVPN profiles. Configs are not uploaded; pasted links, exports, and QR codes can all contain credentials.

## Workflow

1. Paste or open a `vpn://` link, Base64-wrapped AWG/WireGuard config, native `.conf`, or Amnezia JSON payload. Select **Load profile** for pasted input, or use **Try example** to start with sample data.
2. Edit the **Profile name**. An optional flag emoji is added to the name without changing the tunnel settings. **Advanced · Embedded JSON** exposes the complete payload and nested `last_config` fields.
3. Copy or download the new **Amnezia link**, or use **QR code** and scan it with AmneziaVPN’s scanner. The editor uses one QR code when the compressed payload fits. Over the size limit, or if you choose to split a dense QR, scan every frame without closing the scanner. For supported AWG/WireGuard profiles, switch to **Native .conf** to copy or download the original or reconstructed tunnel config.

Full-access exports retain their admin credentials; treat them as secrets.

The editor preserves existing payload fields and checks JSON syntax, not whether arbitrary JSON will import or connect. If a `last_config` contains both structured fields and a `config` string, the native export uses the string.

## Development

```bash
npm install
npm run dev
npm test
npm run build
```

Tests use Node.js 22.18+. The UI uses Mantine and Lucide. The reusable codec lives in `src/lib/awg-vpn`; browser-facing format adapters are in `src/converter/conversion`. QR framing mirrors the AmneziaVPN client's multipart import format.

Vite builds with `base: './'` for GitHub Pages project paths. `.github/workflows/deploy.yml` deploys `dist/` on pushes to `main` when Pages is configured to use GitHub Actions.
