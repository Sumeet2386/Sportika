export interface DetectedAddress {
  line1: string;
  line2: string;
  city: string;
  state: string;
  pincode: string;
}

function getBrowserPosition(enableHighAccuracy: boolean, timeout: number): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy,
      timeout,
      maximumAge: enableHighAccuracy ? 60000 : 300000,
    });
  });
}

async function reverseGeocodeNominatim(lat: number, lon: number): Promise<DetectedAddress | null> {
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}&addressdetails=1`,
      { headers: { Accept: 'application/json' } }
    );
    if (!res.ok) return null;
    const data = await res.json();
    const addr = data?.address || {};
    const line1Parts = [addr.house_number, addr.building, addr.road].filter(Boolean);
    const line2Parts = [addr.suburb || addr.neighbourhood || addr.quarter, addr.city_district].filter(Boolean);
    const city = addr.city || addr.town || addr.village || addr.state_district || '';
    const state = addr.state || '';
    const pincode = addr.postcode ? String(addr.postcode).replace(/\s+/g, '').slice(0, 6) : '';
    if (!city && !state && !pincode) return null;
    return { line1: line1Parts.join(', '), line2: line2Parts.join(', '), city, state, pincode };
  } catch {
    return null;
  }
}

async function reverseGeocodeBigDataCloud(lat: number, lon: number): Promise<DetectedAddress | null> {
  try {
    const res = await fetch(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}&localityLanguage=en`,
      { headers: { Accept: 'application/json' } }
    );
    if (!res.ok) return null;
    const data = await res.json();
    const city = data?.city || data?.locality || '';
    const state = data?.principalSubdivision || '';
    const pincode = data?.postcode ? String(data.postcode).replace(/\s+/g, '').slice(0, 6) : '';
    const line2 = data?.locality && data.locality !== city ? data.locality : '';
    if (!city && !state && !pincode) return null;
    return { line1: '', line2, city, state, pincode };
  } catch {
    return null;
  }
}

async function detectViaIp(): Promise<DetectedAddress | null> {
  try {
    const res = await fetch('https://ipapi.co/json/', { headers: { Accept: 'application/json' } });
    if (res.ok) {
      const data = await res.json();
      if (!data?.error && (data?.city || data?.region)) {
        return {
          line1: '',
          line2: '',
          city: data.city || '',
          state: data.region || '',
          pincode: data.postal ? String(data.postal).replace(/\s+/g, '').slice(0, 6) : '',
        };
      }
    }
  } catch {
    // Try secondary IP provider
  }

  try {
    const res = await fetch('https://ipwho.is/', { headers: { Accept: 'application/json' } });
    if (res.ok) {
      const data = await res.json();
      if (data?.success && (data?.city || data?.region)) {
        return {
          line1: '',
          line2: '',
          city: data.city || '',
          state: data.region || '',
          pincode: data.postal ? String(data.postal).replace(/\s+/g, '').slice(0, 6) : '',
        };
      }
    }
  } catch {
    // Ignore
  }
  return null;
}

/**
 * Uses browser Geolocation (high-accuracy -> low-accuracy) + reverse geocoding
 * (Nominatim -> BigDataCloud), with automatic IP geolocation fallback when GPS/Wi-Fi
 * positioning is unavailable.
 */
export async function detectCurrentAddress(): Promise<DetectedAddress> {
  let position: GeolocationPosition | null = null;

  if (typeof navigator !== 'undefined' && navigator.geolocation) {
    try {
      position = await getBrowserPosition(true, 7000);
    } catch (err: any) {
      if (err?.code === 1) {
        throw new Error('Location access was denied. Please allow location permission in your browser.');
      }
      try {
        position = await getBrowserPosition(false, 7000);
      } catch (fallbackErr: any) {
        if (fallbackErr?.code === 1) {
          throw new Error('Location access was denied. Please allow location permission in your browser.');
        }
        position = null;
      }
    }
  }

  if (position) {
    const { latitude, longitude } = position.coords;
    const nominatim = await reverseGeocodeNominatim(latitude, longitude);
    if (nominatim) return nominatim;

    const bdc = await reverseGeocodeBigDataCloud(latitude, longitude);
    if (bdc) return bdc;
  }

  const ipDetected = await detectViaIp();
  if (ipDetected) return ipDetected;

  throw new Error('Could not detect your location. Please enter your address manually.');
}

