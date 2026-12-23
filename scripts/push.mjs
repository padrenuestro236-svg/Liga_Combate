// ---------------------------------------------------------------------------
// Avisos push, sin librerías: solo el crypto que trae Node.
// Monta el sobre que esperan los móviles (RFC 8291, aes128gcm) y lo firma
// con nuestras llaves VAPID (RFC 8292). Nada de esto sale de aquí.
// ---------------------------------------------------------------------------
import crypto from "node:crypto";

const b64u = b => Buffer.from(b).toString("base64url");
const deB64u = s => Buffer.from(String(s), "base64url");
const hmac = (llave, dato) => crypto.createHmac("sha256", llave).update(dato).digest();

// HKDF recortado: una sola vuelta, que es lo único que pide el estándar.
function deriva(salt, ikm, info, largo) {
  const prk = hmac(salt, ikm);
  return hmac(prk, Buffer.concat([Buffer.from(info), Buffer.from([1])])).slice(0, largo);
}

/* Las llaves P-256 vienen en crudo (65 bytes, empezando por 0x04). Node las
   quiere envueltas, así que las envolvemos a mano. */
const CAB_PUB = Buffer.from("3059301306072a8648ce3d020106082a8648ce3d030107034200", "hex");
const pubDesde = crudo => crypto.createPublicKey({
  key: Buffer.concat([CAB_PUB, crudo]), format: "der", type: "spki" });
/* La privada son 32 bytes pelados. Para que Node la acepte hay que decirle
   también el punto público, que se saca de la pública de 65 bytes. */
const privDesde = (d, publica) => {
  const p = deB64u(publica);
  return crypto.createPrivateKey({ format: "jwk", key: {
    kty: "EC", crv: "P-256", d: b64u(deB64u(d)),
    x: b64u(p.slice(1, 33)), y: b64u(p.slice(33, 65)) } });
};

export function parDeLlaves() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("ec", { namedCurve: "prime256v1" });
  const j = privateKey.export({ format: "jwk" });
  return { publica: b64u(Buffer.concat([Buffer.from([4]), deB64u(j.x), deB64u(j.y)])),
           privada: j.d };
}

/* El cuerpo cifrado. `sub` es lo que guardó el navegador: endpoint, p256dh y auth. */
export function cifra(texto, p256dh, auth, efimeras) {
  const suPub = deB64u(p256dh), secreto = deB64u(auth);
  const yo = efimeras || crypto.generateKeyPairSync("ec", { namedCurve: "prime256v1" });
  const miPub = yo.publicKey.export({ format: "der", type: "spki" }).slice(-65);
  const compartido = crypto.diffieHellman({ privateKey: yo.privateKey, publicKey: pubDesde(suPub) });

  const info = Buffer.concat([Buffer.from("WebPush: info\0"), suPub, miPub]);
  const ikm = deriva(secreto, compartido, info, 32);
  const salt = efimeras && efimeras.salt ? efimeras.salt : crypto.randomBytes(16);
  const cek = deriva(salt, ikm, "Content-Encoding: aes128gcm\0", 16);
  const nonce = deriva(salt, ikm, "Content-Encoding: nonce\0", 12);

  const c = crypto.createCipheriv("aes-128-gcm", cek, nonce);
  const cuerpo = Buffer.concat([c.update(Buffer.concat([Buffer.from(texto, "utf8"), Buffer.from([2])])),
                                c.final(), c.getAuthTag()]);
  const cab = Buffer.alloc(21); salt.copy(cab, 0);
  cab.writeUInt32BE(4096, 16); cab.writeUInt8(65, 20);
  return Buffer.concat([cab, miPub, cuerpo]);
}

/* La firma que demuestra que el aviso lo mandamos nosotros y no un cualquiera. */
export function firmaVapid(endpoint, publica, privada, correo) {
  const origen = new URL(endpoint).origin;
  const cab = b64u(JSON.stringify({ typ: "JWT", alg: "ES256" }));
  const cuerpo = b64u(JSON.stringify({
    aud: origen, exp: Math.floor(Date.now() / 1000) + 11 * 3600, sub: correo || "mailto:liga@combate.app" }));
  const firma = crypto.sign("sha256", Buffer.from(cab + "." + cuerpo), {
    key: privDesde(privada, publica), dsaEncoding: "ieee-p1363" });
  return `vapid t=${cab}.${cuerpo}.${b64u(firma)}, k=${publica}`;
}

/* Manda uno. Devuelve el código: 404 y 410 quieren decir "ya no existe". */
export async function manda(sub, texto, llaves) {
  const cuerpo = cifra(texto, sub.p256dh, sub.auth);
  const r = await fetch(sub.endpoint, { method: "POST", body: cuerpo, headers: {
    "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream",
    "TTL": "86400", "Urgency": "normal",
    "Authorization": firmaVapid(sub.endpoint, llaves.publica, llaves.privada, llaves.correo) } });
  return r.status;
}
