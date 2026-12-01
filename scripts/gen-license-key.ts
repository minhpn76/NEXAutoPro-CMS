// Prints a fresh Ed25519 pair for the licence token, ready for .env (PEM with \n escaped).
import { exportPKCS8, exportSPKI, generateKeyPair } from "jose";

async function main() {
  const { privateKey, publicKey } = await generateKeyPair("EdDSA", { crv: "Ed25519", extractable: true });
  const oneLine = (pem: string) => pem.trim().replace(/\n/g, "\\n");
  console.log(`LICENSE_PRIVATE_KEY="${oneLine(await exportPKCS8(privateKey))}"`);
  console.log(`LICENSE_PUBLIC_KEY="${oneLine(await exportSPKI(publicKey))}"`);
}
main();
