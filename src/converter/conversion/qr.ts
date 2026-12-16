import { base64UrlToBytes, bytesToBase64Url, cleanVpnLink } from '../../lib/awg-vpn/base64.ts';

export function amneziaSingleQr(link: string): string | undefined {
  const payload = cleanVpnLink(link).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  // Amnezia's scanner accepts raw Base64URL. A version 40-L QR holds 2,953 byte-mode characters.
  return payload.length <= 2953 && /^[\w-]+$/.test(payload) ? payload : undefined;
}

// Matches Amnezia's QDataStream layout: magic, total, index, length-prefixed QByteArray.
export function amneziaQrFrames(link: string): string[] {
  const bytes = base64UrlToBytes(cleanVpnLink(link));
  const chunkSize = 850;
  const total = Math.ceil(bytes.length / chunkSize);
  if (!total || total > 255) throw new Error('This link cannot be represented as an Amnezia QR series. Copy the link instead.');

  return Array.from({ length: total }, (_, index) => {
    const chunk = bytes.subarray(index * chunkSize, (index + 1) * chunkSize);
    const frame = new Uint8Array(8 + chunk.length);
    const header = new DataView(frame.buffer);
    header.setUint16(0, 1984);
    header.setUint8(2, total);
    header.setUint8(3, index);
    header.setUint32(4, chunk.length);
    frame.set(chunk, 8);
    return bytesToBase64Url(frame);
  });
}
