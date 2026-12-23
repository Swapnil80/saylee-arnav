import type { GuestIdentity } from '../types';

const STORAGE_NAME_KEY = 'wedding_uploader_name_v1';
const STORAGE_DEVICE_KEY = 'wedding_uploader_device_id_v1';
const STORAGE_FINGERPRINTS_KEY = 'wedding_uploaded_fingerprints_v1';
const STORAGE_ADMIN_PIN_KEY = 'wedding_admin_pin_session_v1';

function generateUuidV4(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function getOrCreateDeviceId(): string {
  try {
    const existing = localStorage.getItem(STORAGE_DEVICE_KEY);
    if (existing && /^[a-zA-Z0-9_-]{16,80}$/.test(existing)) {
      return existing;
    }
    const created = generateUuidV4();
    localStorage.setItem(STORAGE_DEVICE_KEY, created);
    return created;
  } catch {
    return generateUuidV4();
  }
}

export function loadGuestIdentity(): GuestIdentity | null {
  try {
    const uploaderName = localStorage.getItem(STORAGE_NAME_KEY)?.trim();
    if (!uploaderName) return null;
    const uploaderDeviceId = getOrCreateDeviceId();
    return { uploaderName, uploaderDeviceId };
  } catch {
    return null;
  }
}

export function saveGuestName(rawName: string): GuestIdentity {
  const uploaderName = rawName.trim().replace(/\s+/g, ' ').slice(0, 50);
  const uploaderDeviceId = getOrCreateDeviceId();
  try {
    localStorage.setItem(STORAGE_NAME_KEY, uploaderName);
    localStorage.setItem(STORAGE_DEVICE_KEY, uploaderDeviceId);
  } catch {
    // Ignore storage quota / private mode failures
  }
  return { uploaderName, uploaderDeviceId };
}

export function fileFingerprint(file: File): string {
  return `${file.name}|${file.size}|${file.lastModified}`;
}

export function loadUploadedFingerprints(): Set<string> {
  try {
    const raw = localStorage.getItem(STORAGE_FINGERPRINTS_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.filter((s) => typeof s === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

export function rememberUploadedFingerprint(fingerprint: string): void {
  try {
    const set = loadUploadedFingerprints();
    set.add(fingerprint);
    // Keep last 500 fingerprints to stay tiny in localStorage
    const list = Array.from(set).slice(-500);
    localStorage.setItem(STORAGE_FINGERPRINTS_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage failures
  }
}

export function getSavedAdminPin(): string | null {
  try {
    return sessionStorage.getItem(STORAGE_ADMIN_PIN_KEY);
  } catch {
    return null;
  }
}

export function saveAdminPin(pin: string | null): void {
  try {
    if (pin) {
      sessionStorage.setItem(STORAGE_ADMIN_PIN_KEY, pin);
    } else {
      sessionStorage.removeItem(STORAGE_ADMIN_PIN_KEY);
    }
  } catch {
    // Ignore
  }
}

