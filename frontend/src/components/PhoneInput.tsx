import React, { useState, useEffect } from 'react';

export interface CountryOption {
  iso: string;
  flag: string;
  dial: string;
  name: string;
  maxDigits: number;
  placeholder: string;
}

export const PHONE_COUNTRIES: CountryOption[] = [
  { iso: 'IN', flag: '🇮🇳', dial: '+91', name: 'India', maxDigits: 10, placeholder: '9876543210' },
  { iso: 'US', flag: '🇺🇸', dial: '+1', name: 'United States', maxDigits: 10, placeholder: '4155551234' },
  { iso: 'GB', flag: '🇬🇧', dial: '+44', name: 'United Kingdom', maxDigits: 11, placeholder: '7911123456' },
  { iso: 'AE', flag: '🇦🇪', dial: '+971', name: 'UAE', maxDigits: 9, placeholder: '501234567' },
  { iso: 'SG', flag: '🇸🇬', dial: '+65', name: 'Singapore', maxDigits: 8, placeholder: '81234567' },
  { iso: 'AU', flag: '🇦🇺', dial: '+61', name: 'Australia', maxDigits: 9, placeholder: '412345678' },
  { iso: 'CA', flag: '🇨🇦', dial: '+1', name: 'Canada', maxDigits: 10, placeholder: '4165551234' },
  { iso: 'DE', flag: '🇩🇪', dial: '+49', name: 'Germany', maxDigits: 11, placeholder: '15123456789' },
  { iso: 'FR', flag: '🇫🇷', dial: '+33', name: 'France', maxDigits: 9, placeholder: '612345678' },
  { iso: 'JP', flag: '🇯🇵', dial: '+81', name: 'Japan', maxDigits: 10, placeholder: '9012345678' },
];

function parsePhoneValue(value: string): { country: CountryOption; local: string } {
  const trimmed = (value || '').trim();
  if (trimmed.startsWith('+')) {
    const sorted = [...PHONE_COUNTRIES].sort((a, b) => b.dial.length - a.dial.length);
    const match = sorted.find((c) => trimmed.startsWith(c.dial));
    if (match) {
      const local = trimmed.slice(match.dial.length).replace(/\D/g, '').slice(0, match.maxDigits);
      return { country: match, local };
    }
  }
  const digits = trimmed.replace(/\D/g, '');
  if (digits.startsWith('91') && digits.length === 12) {
    return { country: PHONE_COUNTRIES[0], local: digits.slice(2) };
  }
  return { country: PHONE_COUNTRIES[0], local: digits.slice(0, PHONE_COUNTRIES[0].maxDigits) };
}

interface PhoneInputProps {
  value: string;
  onChange: (value: string) => void;
  id?: string;
  required?: boolean;
  autoComplete?: string;
}

export default function PhoneInput({ value, onChange, id, required, autoComplete = 'tel' }: PhoneInputProps) {
  const parsed = parsePhoneValue(value);
  const [selectedIso, setSelectedIso] = useState(parsed.country.iso);

  useEffect(() => {
    if (value?.trim().startsWith('+')) {
      setSelectedIso(parsePhoneValue(value).country.iso);
    }
  }, [value]);

  const activeCountry = PHONE_COUNTRIES.find((c) => c.iso === selectedIso) || PHONE_COUNTRIES[0];
  const localDigits = parsed.local;

  const emitChange = (country: CountryOption, digits: string) => {
    if (!digits) {
      onChange('');
      return;
    }
    onChange(`${country.dial} ${digits}`);
  };

  return (
    <div style={{ display: 'flex', gap: 8, alignItems: 'stretch', width: '100%' }}>
      <select
        aria-label="Country code"
        value={activeCountry.iso}
        onChange={(e) => {
          const next = PHONE_COUNTRIES.find((c) => c.iso === e.target.value) || PHONE_COUNTRIES[0];
          setSelectedIso(next.iso);
          emitChange(next, localDigits.slice(0, next.maxDigits));
        }}
        className="form-input"
        style={{
          width: 112,
          flexShrink: 0,
          paddingLeft: 10,
          paddingRight: 6,
          fontWeight: 600,
          fontSize: '0.88rem',
          cursor: 'pointer',
          background: '#FFFFFF',
        }}
      >
        {PHONE_COUNTRIES.map((c) => (
          <option key={c.iso} value={c.iso}>
            {c.flag} {c.iso} ({c.dial})
          </option>
        ))}
      </select>
      <input
        id={id}
        type="tel"
        inputMode="numeric"
        className="form-input"
        placeholder={`${activeCountry.dial} ${activeCountry.placeholder}`}
        value={localDigits}
        maxLength={activeCountry.maxDigits}
        required={required}
        autoComplete={autoComplete}
        onChange={(e) => {
          const digits = e.target.value.replace(/\D/g, '').slice(0, activeCountry.maxDigits);
          emitChange(activeCountry, digits);
        }}
        style={{ flex: 1, minWidth: 0 }}
      />
    </div>
  );
}
