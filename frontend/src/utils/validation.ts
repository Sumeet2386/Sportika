/**
 * Shared validation helpers for email, Indian phone numbers, and PIN codes.
 */

export function normalizeIndianPhone(phone: string): string {
  const digits = phone.replace(/[\s\-()]/g, '');
  if (digits.startsWith('+91') && digits.length === 13) return digits.slice(3);
  if (digits.startsWith('91') && digits.length === 12) return digits.slice(2);
  if (digits.startsWith('0') && digits.length === 11) return digits.slice(1);
  return digits;
}

export function isValidPhone(phone: string): boolean {
  const normalized = normalizeIndianPhone(phone.trim());
  if (!/^[6-9]\d{9}$/.test(normalized)) return false;
  if (/^(\d)\1{9}$/.test(normalized)) return false;
  return true;
}

export function isValidEmail(email: string): boolean {
  const trimmed = email.trim();
  if (!trimmed || trimmed.includes('..')) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed);
}

export function isValidPincode(pincode: string): boolean {
  return /^[1-9]\d{5}$/.test(pincode.trim());
}
