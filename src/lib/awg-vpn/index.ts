export type * from "./types.ts";
export { decodeWrappedConfig, encodeWrappedConfig } from "./native/wrapped-config.ts";

export {
  decodeVpnLinkPayload,
  encodeVpnLinkPayload,
  parseVpnLinkJson,
} from "./amnezia/payload.ts";

export {
  decodeVpnLink,
  encodeVpnLink,
  nativeConfigFromPayload,
} from "./amnezia/index.ts";

export {
  deriveWireGuardPublicKey,
  detectConfigProtocol,
  detectInputType,
  inferContainer,
  inferProtocolVersion,
  parseAwgConfig,
  stringifyAwgConfig,
} from "./native/native-config.ts";
