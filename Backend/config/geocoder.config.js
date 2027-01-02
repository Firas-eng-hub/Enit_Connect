const NodeGeocoder = require('node-geocoder');
const { runInBackground } = require('../utils/background');

const geoapifyKey = process.env.GEOAPIFY_API_KEY;
const openStreetOptions = {
  provider: 'openstreetmap',
  httpAdapter: 'https',
  formatter: null
};

const getOpenStreetGeocoder = () => NodeGeocoder(openStreetOptions);

const normalizeGeoapifyFeature = (feature) => {
  const props = feature?.properties || {};
  const city = props.city || props.county || props.state || '';
  if (props.lat == null || props.lon == null) {
    return null;
  }
  return {
    latitude: props.lat,
    longitude: props.lon,
    city: city || undefined,
    country: props.country || undefined,
    formattedAddress: props.formatted || undefined,
    administrativeLevels: {
      level1long: props.state || undefined,
      level2long: city || undefined
    }
  };
};

const geoapifySearch = async (text) => {
  if (!geoapifyKey) {
    return null;
  }
  const url = `https://api.geoapify.com/v1/geocode/search?text=${encodeURIComponent(text)}&lang=en&apiKey=${geoapifyKey}`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Geoapify request failed with status ${response.status}`);
  }
  const data = await response.json();
  const results = (data.features || []).map(normalizeGeoapifyFeature).filter(Boolean);
  return results;
};

const geoapifyReverse = async (lat, lon) => {
  if (!geoapifyKey) {
    return null;
  }
  const url = `https://api.geoapify.com/v1/geocode/reverse?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}&lang=en&apiKey=${geoapifyKey}`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Geoapify reverse request failed with status ${response.status}`);
  }
  const data = await response.json();
  const results = (data.features || []).map(normalizeGeoapifyFeature).filter(Boolean);
  return results;
};

const geocodeWithFallback = async (address, country, language) => {
  if (geoapifyKey) {
    try {
      const results = await geoapifySearch(address);
      if (results && results.length > 0) {
        return results;
      }
    } catch (err) {
      console.error('Geoapify geocoding failed:', err.message);
    }
  }
  const geocoder = getOpenStreetGeocoder();
  return geocoder.geocode({
    address,
    country,
    language
  });
};

const clean = (value) => String(value || '').replace(/[',\s]+/g, ' ').trim();

const pickBestMatch = (results, city) => {
  const wanted = city.toLowerCase();
  const byCity = (results || []).find((item) =>
    (item.city || item.administrativeLevels?.level2long || '').toLowerCase().includes(wanted));
  return byCity || results?.[0] || null;
};

/**
 * Coordinates of a place, or null. Leave `address` out for people: everything passed here is
 * sent to the geocoding provider.
 */
const findCoordinates = async ({ address, city, country }) => {
  const place = { address: clean(address), city: clean(city), country: clean(country) || 'Tunisia' };
  if (!place.address && !place.city) return null;
  const attempts = [[place.address, place.city, place.country], [place.city, place.country]]
    .map((parts) => parts.filter(Boolean).join(', '));
  for (const text of new Set(attempts)) {
    const match = pickBestMatch(await geocodeWithFallback(text, place.country, 'en'), place.city);
    if (match) return { latitude: match.latitude, longitude: match.longitude };
  }
  return null;
};

/** Find an account's coordinates after the response, so a slow provider never holds up a request. */
const locateInBackground = (repository, id, place) =>
  runInBackground(
    findCoordinates(place)
      .then((found) => found && repository.setCoordinates(id, found))
      .catch((err) => console.error('Geocoding failed:', err.message))
  );

// Only lat/lon are ever forwarded to the geocoding provider. Passing the whole
// req.query through let a caller inject arbitrary extra parameters into the
// outbound provider request (and would be an options-injection gadget under
// prototype pollution).
const toCoordinate = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

function reverse(req, res, callback) {
  const { lat, lon, latitude, longitude } = req.query || {};
  const latValue = toCoordinate(lat ?? latitude);
  const lonValue = toCoordinate(lon ?? longitude);

  if (latValue === null || lonValue === null) {
    return callback(null);
  }

  const reverseQuery = { lat: latValue, lon: lonValue };

  if (geoapifyKey && latValue != null && lonValue != null) {
    geoapifyReverse(latValue, lonValue)
      .then(result => {
        if (result && result.length > 0) {
          callback(result);
          return;
        }
        const geocoder = getOpenStreetGeocoder();
        return geocoder.reverse(reverseQuery).then(callback);
      })
      .catch(err => {
        console.error('Geoapify reverse failed:', err.message);
        const geocoder = getOpenStreetGeocoder();
        return geocoder.reverse(reverseQuery).then(callback);
      })
      .catch(err => {
        console.error('Reverse geocoding failed:', err.message);
        callback(null);
      });
    return;
  }
  const geocoder = getOpenStreetGeocoder();
  geocoder.reverse(reverseQuery)
    .then(result => {
      callback(result);
    })
    .catch(err => {
      console.error('Reverse geocoding failed:', err.message);
      callback(null);
    });
}

const geocodeText = (query, country, language) => {
  return geocodeWithFallback(query, country, language);
};

module.exports = { options: openStreetOptions, findCoordinates, locateInBackground, reverse, geocodeText };
