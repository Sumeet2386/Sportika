export interface DetectedAddress {
  line1: string;
  line2: string;
  city: string;
  state: string;
  pincode: string;
}

/**
 * Uses the browser Geolocation API + OpenStreetMap Nominatim reverse geocoding
 * to auto-fill city, state, PIN code, and street details.
 */
export async function detectCurrentAddress(): Promise<DetectedAddress> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    throw new Error('Geolocation is not supported by your browser.');
  }

  const position = await new Promise<GeolocationPosition>((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 60000,
    });
  }).catch((err: GeolocationPositionError) => {
    if (err.code === err.PERMISSION_DENIED) {
      throw new Error('Location access was denied. Please allow location permission in your browser.');
    }
    if (err.code === err.TIMEOUT) {
      throw new Error('Location request timed out. Please try again or enter manually.');
    }
    throw new Error('Could not detect your location. Please enter your address manually.');
  });

  const { latitude, longitude } = position.coords;
  const res = await fetch(
    `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(latitude)}&lon=${encodeURIComponent(longitude)}&addressdetails=1`,
    {
      headers: {
        Accept: 'application/json',
      },
    }
  );

  if (!res.ok) {
    throw new Error('Could not look up address for your location.');
  }

  const data = await res.json();
  const addr = data?.address || {};

  const line1Parts = [addr.house_number, addr.building, addr.road].filter(Boolean);
  const line2Parts = [addr.suburb || addr.neighbourhood || addr.quarter, addr.city_district].filter(Boolean);

  return {
    line1: line1Parts.join(', '),
    line2: line2Parts.join(', '),
    city: addr.city || addr.town || addr.village || addr.state_district || '',
    state: addr.state || '',
    pincode: addr.postcode ? String(addr.postcode).replace(/\s+/g, '').slice(0, 6) : '',
  };
}

