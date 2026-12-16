import { Loader } from '@googlemaps/js-api-loader';

// Check API key from localStorage or Vite environment variable
export function getGoogleMapsApiKey() {
  return localStorage.getItem('google_maps_api_key') || import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';
}

export function setGoogleMapsApiKey(key) {
  if (key) {
    localStorage.setItem('google_maps_api_key', key.trim());
  } else {
    localStorage.removeItem('google_maps_api_key');
  }
}

let loaderInstance = null;
let googleMapsPromise = null;

export function loadGoogleMaps(apiKeyOverride) {
  const apiKey = apiKeyOverride || getGoogleMapsApiKey();
  
  // If already loaded on window.google
  if (window.google && window.google.maps) {
    return Promise.resolve(window.google.maps);
  }

  loaderInstance = new Loader({
    apiKey: apiKey || '', // can load without key for testing/dev or with actual key
    version: 'weekly',
    libraries: ['places', 'geometry', 'marker']
  });

  googleMapsPromise = loaderInstance.load().then((google) => {
    return google.maps;
  });

  return googleMapsPromise;
}

// Dark Mode Map Styles matching zinc-950 theme
export const DARK_MAP_STYLES = [
  { elementType: 'geometry', stylers: [{ color: '#131b21' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#18181b' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#a1a1aa' }] },
  {
    featureType: 'administrative.locality',
    elementType: 'labels.text.fill',
    stylers: [{ color: '#f4f4f5' }]
  },
  {
    featureType: 'poi',
    elementType: 'labels.text.fill',
    stylers: [{ color: '#71717a' }]
  },
  {
    featureType: 'poi.park',
    elementType: 'geometry',
    stylers: [{ color: '#142823' }]
  },
  {
    featureType: 'road',
    elementType: 'geometry',
    stylers: [{ color: '#27272a' }]
  },
  {
    featureType: 'road',
    elementType: 'geometry.stroke',
    stylers: [{ color: '#3f3f46' }]
  },
  {
    featureType: 'road.highway',
    elementType: 'geometry',
    stylers: [{ color: '#0b3c52' }]
  },
  {
    featureType: 'road.highway',
    elementType: 'geometry.stroke',
    stylers: [{ color: '#072432' }]
  },
  {
    featureType: 'transit',
    elementType: 'geometry',
    stylers: [{ color: '#27272a' }]
  },
  {
    featureType: 'water',
    elementType: 'geometry',
    stylers: [{ color: '#081720' }]
  },
  {
    featureType: 'water',
    elementType: 'labels.text.fill',
    stylers: [{ color: '#3f3f46' }]
  }
];

export const LIGHT_MAP_STYLES = [
  {
    featureType: 'water',
    elementType: 'geometry',
    stylers: [{ color: '#cbe4ee' }]
  },
  {
    featureType: 'road.highway',
    elementType: 'geometry.fill',
    stylers: [{ color: '#0f8a80' }, { lightness: 60 }]
  }
];
