import CryptoJS from 'crypto-js';

const VERIFIER = '__VAULT_OK__';

export function encryptVault(data, password) {
  const payload = {
    verifier: VERIFIER,
    credentials: data,
    updatedAt: new Date().toISOString(),
  };
  return CryptoJS.AES.encrypt(JSON.stringify(payload), password).toString();
}

export function decryptVault(encrypted, password) {
  try {
    const bytes = CryptoJS.AES.decrypt(encrypted, password);
    const text = bytes.toString(CryptoJS.enc.Utf8);
    if (!text) return null;
    const payload = JSON.parse(text);
    if (payload.verifier !== VERIFIER) return null;
    return payload.credentials;
  } catch {
    return null;
  }
}

export function encryptForSync(data, password) {
  return CryptoJS.AES.encrypt(JSON.stringify(data), password).toString();
}

export function decryptFromSync(encrypted, password) {
  try {
    const bytes = CryptoJS.AES.decrypt(encrypted, password);
    const text = bytes.toString(CryptoJS.enc.Utf8);
    if (!text) return null;
    return JSON.parse(text);
  } catch {
    return null;
  }
}
