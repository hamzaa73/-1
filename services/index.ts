import { AppSettings, Booking, LatLngTuple, NominatimResult, RouteInfo } from '../types';

// --- Local Storage Service ---

const SETTINGS_KEY = 'app_settings';
const BOOKINGS_KEY = 'bookingsList';
const RECENT_SEARCHES_KEY = 'recent_searches';
const MAX_RECENT_SEARCHES = 5;
const AUTH_KEY = 'is_authenticated';


// API Key for OpenRouteService to calculate driving routes.
const ORS_API_KEY: string = "eyJvcmciOiI1YjNjZTM1OTc4NTExMTAwMDFjZjYyNDgiLCJpZCI6ImY2YTdlODVhMjk2YjQ0OWFhMjFmYmY1ODhlNDdkNWJmIiwiaCI6Im11cm11cjY0In0=";


export const storageService = {
  loadSettings: (): AppSettings => {
    try {
      const storedSettings = localStorage.getItem(SETTINGS_KEY);
      if (storedSettings) {
        const parsed = JSON.parse(storedSettings);
        // Basic validation to prevent malformed settings
        return {
          isDarkMode: parsed.isDarkMode ?? false,
          notificationsEnabled: parsed.notificationsEnabled ?? true,
          autoLocation: parsed.autoLocation ?? true,
          language: ['ar', 'en'].includes(parsed.language) ? parsed.language : 'ar',
        };
      }
    } catch (error) {
      console.error("Failed to load settings from localStorage", error);
    }
    return {
      isDarkMode: false,
      notificationsEnabled: true,
      autoLocation: true,
      language: 'ar',
    };
  },
  saveSettings: (settings: AppSettings): void => {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch (error) {
      console.error("Failed to save settings to localStorage", error);
    }
  },
  loadBookings: (): Booking[] => {
    try {
      const storedBookings = localStorage.getItem(BOOKINGS_KEY);
      return storedBookings ? JSON.parse(storedBookings) : [];
    } catch (error) {
      console.error("Failed to load bookings from localStorage", error);
      return [];
    }
  },
  saveBookings: (bookings: Booking[]): void => {
    try {
      localStorage.setItem(BOOKINGS_KEY, JSON.stringify(bookings));
    } catch (error) {
      console.error("Failed to save bookings to localStorage", error);
    }
  },
  loadRecentSearches: (): NominatimResult[] => {
    try {
      const stored = localStorage.getItem(RECENT_SEARCHES_KEY);
      return stored ? JSON.parse(stored) : [];
    } catch (error) {
      console.error("Failed to load recent searches", error);
      return [];
    }
  },
  saveRecentSearch: (search: NominatimResult): void => {
      try {
        let recents = storageService.loadRecentSearches();
        recents = recents.filter(r => r.display_name !== search.display_name);
        recents.unshift(search);
        if (recents.length > MAX_RECENT_SEARCHES) {
          recents = recents.slice(0, MAX_RECENT_SEARCHES);
        }
        localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(recents));
      } catch (error) {
        console.error("Failed to save recent search", error);
      }
  },
};

// --- Authentication Service (Mock) ---
export const authService = {
  isAuthenticated: (): boolean => {
    try {
      return localStorage.getItem(AUTH_KEY) === 'true';
    } catch (e) {
      return false;
    }
  },
  login: async (email?: string, password?: string): Promise<boolean> => {
    // Mock login: in a real app, this would be a network request
    // For now, we just pretend it's successful after a short delay
    return new Promise(resolve => {
      setTimeout(() => {
        try {
          localStorage.setItem(AUTH_KEY, 'true');
          resolve(true);
        } catch (e) {
          resolve(false);
        }
      }, 500);
    });
  },
  signup: async (name?: string, email?: string, password?: string): Promise<boolean> => {
    // Mock signup is the same as login for this example
    return authService.login(email, password);
  },
  logout: (): void => {
    try {
      localStorage.removeItem(AUTH_KEY);
    } catch (e) {
      console.error("Failed to log out", e);
    }
  }
};


// --- API Service ---

/**
 * Generates a fallback straight-line route when the primary routing service fails.
 * @param start The starting coordinates.
 * @param end The ending coordinates.
 * @returns A RouteInfo object with a simulated path.
 */
const generateFallbackRoute = (start: LatLngTuple, end: LatLngTuple): RouteInfo => {
    const route: LatLngTuple[] = [];
    const numPoints = 40;
    const latStep = (end[0] - start[0]) / (numPoints - 1);
    const lngStep = (end[1] - start[1]) / (numPoints - 1);

    for (let i = 0; i < numPoints; i++) {
        route.push([start[0] + latStep * i, start[1] + lngStep * i]);
    }

    // Estimate distance using Haversine formula
    const R = 6371; // Earth's radius in km
    const dLat = (end[0] - start[0]) * Math.PI / 180;
    const dLon = (end[1] - start[1]) * Math.PI / 180;
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
              Math.cos(start[0] * Math.PI / 180) * Math.cos(end[0] * Math.PI / 180) *
              Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const distance = R * c;
    
    // Estimate duration assuming an average speed of 40 km/h
    const duration = (distance / 40) * 60; // duration in minutes

    return { distance, duration, route };
};

export const apiService = {
  fetchRoute: async (start: LatLngTuple, end: LatLngTuple, preference: 'fastest' | 'shortest' = 'fastest'): Promise<{ info: RouteInfo | null, error: string | null }> => {
    // OSRM URL format: https://router.project-osrm.org/route/v1/driving/{lng1},{lat1};{lng2},{lat2}?overview=full&geometries=geojson
    const [startLat, startLng] = start;
    const [endLat, endLng] = end;
    const url = `https://router.project-osrm.org/route/v1/driving/${startLng},${startLat};${endLng},${endLat}?overview=full&geometries=geojson`;

    // The 'preference' parameter is not used by this simple OSRM URL but is kept for signature compatibility.

    try {
      const response = await fetch(url);

      if (!response.ok) {
        console.error("Failed to fetch route from OSRM, generating fallback.", response.status, response.statusText);
        const fallbackInfo = generateFallbackRoute(start, end);
        return { info: fallbackInfo, error: `OSRM Error: ${response.status}` };
      }

      const data = await response.json();

      if (data.code !== 'Ok' || !data.routes || data.routes.length === 0) {
        console.warn("OSRM API returned no route, generating fallback.", data.code);
        const fallbackInfo = generateFallbackRoute(start, end);
        return { info: fallbackInfo, error: null };
      }
      
      const routeData = data.routes[0];
      // OSRM geometry coordinates are [longitude, latitude], need to be swapped for Leaflet ([latitude, longitude])
      const coords = routeData.geometry.coordinates.map((c: [number, number]) => [c[1], c[0]] as LatLngTuple);
      
      return {
        info: {
          distance: routeData.distance / 1000, // OSRM distance is in meters, convert to km
          duration: routeData.duration / 60,   // OSRM duration is in seconds, convert to minutes
          route: coords,
        },
        error: null
      };
    } catch (error) {
      console.error("Network or other error fetching route from OSRM, generating fallback:", error);
      const fallbackInfo = generateFallbackRoute(start, end);
      return { info: fallbackInfo, error: (error as Error).message };
    }
  },
  searchLocation: async (query: string, lang: string): Promise<NominatimResult[]> => {
    if (query.trim().length < 3) return [];
    const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}&format=json&addressdetails=1&limit=5&countrycodes=ye&accept-language=${lang}`;
    
    try {
      const response = await fetch(url);
      if (!response.ok) {
        console.error("Failed to search location:", response.statusText);
        return [];
      }
      const data = await response.json();
      return data as NominatimResult[];
    } catch (error) {
      console.error("Error searching location from Nominatim:", error);
      return [];
    }
  },
  reverseGeocode: async (latlng: LatLngTuple, lang: string): Promise<string | null> => {
    const [lat, lon] = latlng;
    const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}&accept-language=${lang}`;
    
    try {
      const response = await fetch(url);
      if (!response.ok) {
        console.error("Error reverse geocoding:", response.statusText);
        return null;
      }
      const data = await response.json();
      return data.display_name || null;
    } catch (error) {
      console.error("Error reverse geocoding:", error);
      return null;
    }
  },
};

// --- Geolocation Service ---

export const geolocationService = {
  getCurrentPosition: (options?: PositionOptions): Promise<GeolocationPosition> => {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error("Geolocation is not supported by your browser."));
        return;
      }
      navigator.geolocation.getCurrentPosition(resolve, reject, options);
    });
  }
};


// --- Persistent Driver Background Service ---
class DriverBackgroundService {
    private watchId: number | null = null;
    isOnline: boolean = false;
    activeTripStatus: Booking['status'] | null = null;

    constructor() {
        // On initial load, ensure driver is considered offline
        this.broadcastState();
    }

    private broadcastState(position?: GeolocationPosition) {
        const locationData = {
            driver_lat: position?.coords.latitude,
            driver_lng: position?.coords.longitude,
            driver_is_online: this.isOnline,
            driver_active: !!this.activeTripStatus && this.activeTripStatus !== 'completed',
            driver_status: this.activeTripStatus,
        };
        localStorage.setItem("driver_location", JSON.stringify(locationData));
    }

    private startWatching() {
        if (this.watchId !== null) return;

        console.log("Starting GPS watcher...");
        this.watchId = navigator.geolocation.watchPosition(
            (position) => {
                this.broadcastState(position);
            },
            (error) => {
                console.error("Background Geolocation Error:", error);
                // Only go offline if permission is explicitly denied.
                // This makes the service more resilient to temporary signal loss.
                if (error.code === error.PERMISSION_DENIED) {
                    this.goOffline(); 
                }
            },
            { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
        );
    }

    private stopWatching() {
        if (this.watchId !== null) {
            console.log("Stopping GPS watcher...");
            navigator.geolocation.clearWatch(this.watchId);
            this.watchId = null;
        }
    }

    goOnline() {
        if (this.isOnline) return;
        console.log("Driver going online.");
        this.isOnline = true;
        this.startWatching();
        this.broadcastState();
    }

    goOffline() {
        if (!this.isOnline) return;
        console.log("Driver going offline.");
        this.isOnline = false;
        this.stopWatching();
        this.broadcastState();
    }
    
    setActiveTripStatus(status: Booking['status'] | null) {
        console.log("Setting active trip status to:", status);
        this.activeTripStatus = status;
        this.broadcastState();
    }
}

// Instantiate the service as a singleton
const driverBackgroundService = new DriverBackgroundService();

export { driverBackgroundService };