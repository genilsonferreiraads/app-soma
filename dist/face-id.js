const encoder = new TextEncoder();
const decoder = new TextDecoder();
const keyType = { name: "ECDSA", namedCurve: "P-256" };
const requiredFlags = 0x05; // User presence and user verification.

function base64url(bytes) {
  return btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

function decodeBase64url(value) {
  return Uint8Array.from(atob(value.replaceAll("-", "+").replaceAll("_", "/")), (char) => char.charCodeAt(0));
}

function checkClientData(bytes, type, challenge) {
  const data = JSON.parse(decoder.decode(bytes));
  if (data.type !== type || data.challenge !== base64url(challenge)
    || data.origin !== location.origin || data.crossOrigin) {
    throw new Error("Invalid WebAuthn client data");
  }
}

async function checkAuthenticatorData(bytes) {
  const data = new Uint8Array(bytes);
  const rpHash = new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(location.hostname)));
  if (data.length < 37 || (data[32] & requiredFlags) !== requiredFlags
    || !rpHash.every((byte, index) => byte === data[index])) {
    throw new Error("Invalid WebAuthn authenticator data");
  }
}

// WebAuthn encodes ECDSA signatures as DER. Web Crypto expects fixed-width r and s.
function rawSignature(signature) {
  const der = new Uint8Array(signature);
  const raw = new Uint8Array(64);
  if (der.length < 8 || der[0] !== 0x30 || der[1] !== der.length - 2) {
    throw new Error("Invalid ECDSA signature");
  }

  let cursor = 2;
  for (const target of [0, 32]) {
    if (der[cursor++] !== 0x02) throw new Error("Invalid ECDSA signature");
    const length = der[cursor++];
    if (!length || length > 33 || cursor + length > der.length || (der[cursor] & 0x80)) {
      throw new Error("Invalid ECDSA signature");
    }

    const start = length === 33 && der[cursor] === 0 ? cursor + 1 : cursor;
    const value = der.subarray(start, cursor + length);
    if (value.length > 32) throw new Error("Invalid ECDSA signature");
    raw.set(value, target + 32 - value.length);
    cursor += length;
  }

  if (cursor !== der.length) throw new Error("Invalid ECDSA signature");
  return raw;
}

export function isAvailable() {
  return PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
}

export async function register() {
  const challenge = crypto.getRandomValues(new Uint8Array(32));
  const credential = await navigator.credentials.create({
    publicKey: {
      challenge,
      rp: { id: location.hostname, name: "Soma" },
      user: {
        id: crypto.getRandomValues(new Uint8Array(32)),
        name: "Soma",
        displayName: "Soma neste iPhone",
      },
      pubKeyCredParams: [{ type: "public-key", alg: -7 }],
      authenticatorSelection: {
        authenticatorAttachment: "platform",
        residentKey: "required",
        userVerification: "required",
      },
      attestation: "none",
      timeout: 60000,
    },
  });

  const response = credential?.response;
  const publicKey = response?.getPublicKey?.();
  if (!publicKey || response.getPublicKeyAlgorithm() !== -7) {
    throw new Error("Platform credential unavailable");
  }

  checkClientData(response.clientDataJSON, "webauthn.create", challenge);
  await checkAuthenticatorData(response.getAuthenticatorData());
  await crypto.subtle.importKey("spki", publicKey, keyType, false, ["verify"]);
  return { id: base64url(credential.rawId), publicKey: base64url(publicKey) };
}

export async function verify(saved, signal) {
  const challenge = crypto.getRandomValues(new Uint8Array(32));
  const credential = await navigator.credentials.get({
    signal,
    publicKey: {
      challenge,
      rpId: location.hostname,
      allowCredentials: [{ id: decodeBase64url(saved.id), type: "public-key", transports: ["internal"] }],
      userVerification: "required",
      timeout: 30000,
    },
  });

  if (!credential || base64url(credential.rawId) !== saved.id) return false;

  const { authenticatorData, clientDataJSON, signature } = credential.response;
  checkClientData(clientDataJSON, "webauthn.get", challenge);
  await checkAuthenticatorData(authenticatorData);
  const publicKey = await crypto.subtle.importKey("spki", decodeBase64url(saved.publicKey), keyType, false, ["verify"]);
  const clientHash = new Uint8Array(await crypto.subtle.digest("SHA-256", clientDataJSON));
  const data = new Uint8Array(authenticatorData.byteLength + clientHash.byteLength);
  data.set(new Uint8Array(authenticatorData));
  data.set(clientHash, authenticatorData.byteLength);
  return crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, publicKey, rawSignature(signature), data);
}
