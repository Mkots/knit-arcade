import { generateKeyPairSync } from "node:crypto";

export const KEY_ID = "cms-1";

const toHexadecimal = (value = "") => Buffer.from(value, "base64url").toString("hex");

/** With the private key, a CMS proves its administrators to the platform that knows the public one. */
export function createProofKey() {
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  return {
    privateKey: toHexadecimal(privateKey.export({ format: "jwk" }).d),
    /** As the platform reads its setting. */
    publicKeys: JSON.stringify({ [KEY_ID]: toHexadecimal(publicKey.export({ format: "jwk" }).x) }),
  };
}
