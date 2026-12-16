import { x25519 } from "@noble/curves/ed25519.js";
import { base64ToBytes, bytesToBase64 } from "../base64.ts";

export function deriveWireGuardPublicKey(privateKeyBase64: string): string {
  const privateKey = base64ToBytes(privateKeyBase64.trim());
  if (privateKey.length !== 32) {
    throw new Error("WireGuard private key must decode to 32 bytes.");
  }
  return bytesToBase64(x25519.getPublicKey(privateKey));
}
