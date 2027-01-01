/**
 * Shared validation helpers for email, Indian phone numbers, and PIN codes.
 */

export function normalizeIndianPhone(phone: string): string {
  const trimmed = phone.trim();
  if (trimmed.startsWith('+') && !trimmed.startsWith('+91')) {
    const match = trimmed.match(/^(\+\d{1,3})\s*(.*)$/);
    if (match) {
      const localDigits = match[2].replace(/\D/g, '');
      return localDigits ? `${match[1]} ${localDigits}` : '';
    }
  }
  const digits = trimmed.replace(/[\s\-()]/g, '');
  if (digits.startsWith('+91') && digits.length === 13) return digits.slice(3);
  if (digits.startsWith('91') && digits.length === 12) return digits.slice(2);
  if (digits.startsWith('0') && digits.length === 11) return digits.slice(1);
  return digits;
}

export function isValidPhone(phone: string): boolean {
  const trimmed = phone.trim();
  if (trimmed.startsWith('+') && !trimmed.startsWith('+91')) {
    const match = trimmed.match(/^\+\d{1,3}\s*(.*)$/);
    const localDigits = (match ? match[1] : trimmed).replace(/\D/g, '');
    if (localDigits.length < 7 || localDigits.length > 15) return false;
    if (/^(\d)\1+$/.test(localDigits)) return false;
    return true;
  }
  const normalized = normalizeIndianPhone(trimmed);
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
