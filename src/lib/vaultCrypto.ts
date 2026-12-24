import type { VaultIdentityProfile } from '../types.ts';

const VAULT_STORAGE_KEY = 'istay_zm_encrypted_vault_v1';
const SAVED_LODGES_KEY = 'istay_zm_saved_lodges_v1';

interface EncryptedPayload {
  salt: string;
  iv: string;
  ciphertext: string;
  updatedAt: string;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function deriveKey(pin: string, saltBytes: Uint8Array): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, [
    'deriveKey'
  ]);
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: saltBytes.buffer as ArrayBuffer,
      iterations: 120000,
      hash: 'SHA-256'
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export function hasEncryptedVault(): boolean {
  try {
    return Boolean(localStorage.getItem(VAULT_STORAGE_KEY));
  } catch {
    return false;
  }
}

export function getVaultUpdatedAt(): string | null {
  try {
    const raw = localStorage.getItem(VAULT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as EncryptedPayload;
    return parsed.updatedAt ?? null;
  } catch {
    return null;
  }
}

export async function saveEncryptedVault(
  profile: VaultIdentityProfile,
  pin: string
): Promise<void> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(pin, salt);
  const encoded = new TextEncoder().encode(JSON.stringify(profile));
  const cipherBuffer = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv.buffer as ArrayBuffer },
    key,
    encoded
  );

  const payload: EncryptedPayload = {
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(cipherBuffer)),
    updatedAt: new Date().toISOString()
  };

  localStorage.setItem(VAULT_STORAGE_KEY, JSON.stringify(payload));
}

export async function unlockEncryptedVault(pin: string): Promise<VaultIdentityProfile> {
  const raw = localStorage.getItem(VAULT_STORAGE_KEY);
  if (!raw) {
    throw new Error('No encrypted vault exists on this device yet.');
  }
  const payload = JSON.parse(raw) as EncryptedPayload;
  const salt = base64ToBytes(payload.salt);
  const iv = base64ToBytes(payload.iv);
  const ciphertext = base64ToBytes(payload.ciphertext);
  const key = await deriveKey(pin, salt);

  try {
    const plainBuffer = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv.buffer as ArrayBuffer },
      key,
      ciphertext.buffer as ArrayBuffer
    );
    const decoded = new TextDecoder().decode(plainBuffer);
    return JSON.parse(decoded) as VaultIdentityProfile;
  } catch {
    throw new Error('Incorrect vault PIN. Unable to decrypt stored identity.');
  }
}

export function wipeEncryptedVault(): void {
  localStorage.removeItem(VAULT_STORAGE_KEY);
}

export function loadSavedLodgeIds(): string[] {
  try {
    const raw = localStorage.getItem(SAVED_LODGES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

export function persistSavedLodgeIds(ids: string[]): void {
  try {
    localStorage.setItem(SAVED_LODGES_KEY, JSON.stringify(ids));
  } catch {
  }
}
