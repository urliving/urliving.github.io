import React, { useEffect, useRef, useState } from 'react';
import {
  AdvancedMarker,
  APIProvider,
  Map as GoogleMap,
  Pin,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  Car,
  CheckCircle2,
  Compass,
  ExternalLink,
  Footprints,
  Loader2,
  MapPin,
  Navigation,
  Radio,
  TrainFront,
} from 'lucide-react';
import { Listing } from '../types/marketplace';
import { useLocale } from '../contexts/LocaleContext';

interface LatLngCoord {
  lat: number;
  lng: number;
}

type SiteVisitTravelMode = 'DRIVING' | 'WALKING' | 'TRANSIT';

interface RouteDetails {
  distanceMeters: number;
  durationMillis: number;
}

interface PolylineLike {
  setMap: (map: unknown) => void;
  getMap: () => unknown;
  setOptions: (options: {
    strokeColor?: string;
    strokeOpacity?: number;
    strokeWeight?: number;
  }) => void;
}

interface ComputedRouteLike {
  createPolylines: () => PolylineLike[];
  viewport?: unknown;
  distanceMeters?: number;
  durationMillis?: number;
}

interface RoutesLibraryLike {
  Route: {
    computeRoutes: (request: {
      origin: LatLngCoord;
      destination: LatLngCoord;
      travelMode: SiteVisitTravelMode;
      fields: string[];
    }) => Promise<{ routes?: ComputedRouteLike[] }>;
  };
}

const SiteVisitRouteOverlay: React.FC<{
  origin: LatLngCoord;
  destination: LatLngCoord;
  travelMode: SiteVisitTravelMode;
  onRouteSummary: (details: RouteDetails | null) => void;
  onRouteStatus: (status: { loading: boolean; error: string | null }) => void;
}> = ({ origin, destination, travelMode, onRouteSummary, onRouteStatus }) => {
  const map = useMap();
  const routesLib = useMapsLibrary('routes') as unknown as RoutesLibraryLike | null;

  const polylinesRef = useRef<PolylineLike[]>([]);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{
    key: string;
    promise: Promise<{ routes?: ComputedRouteLike[] }>;
  } | null>(null);
  const onRouteSummaryRef = useRef(onRouteSummary);
  const onRouteStatusRef = useRef(onRouteStatus);

  useEffect(() => {
    onRouteSummaryRef.current = onRouteSummary;
    onRouteStatusRef.current = onRouteStatus;
  });

  const originLat = origin.lat;
  const originLng = origin.lng;
  const destLat = destination.lat;
  const destLng = destination.lng;

  useEffect(() => {
    if (!routesLib || !map) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      return;
    }

    const requestKey = `${originLat},${originLng}->${destLat},${destLng}:${travelMode}`;
    if (lastFetchedKeyRef.current === requestKey) {
      polylinesRef.current.forEach((p) => {
        if (p.getMap() !== map) p.setMap(map);
      });
      return;
    }

    let cancelled = false;
    const reusesInFlight = inFlightRef.current?.key === requestKey;
    let activePromise: Promise<{ routes?: ComputedRouteLike[] }>;

    if (reusesInFlight && inFlightRef.current) {
      activePromise = inFlightRef.current.promise;
    } else {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;

      activePromise = routesLib.Route.computeRoutes({
        origin: { lat: originLat, lng: originLng },
        destination: { lat: destLat, lng: destLng },
        travelMode,
        fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
      });
      inFlightRef.current = { key: requestKey, promise: activePromise };
    }

    onRouteStatusRef.current({ loading: true, error: null });

    activePromise
      .then(({ routes }) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;

        if (!routes || routes.length === 0) {
          onRouteSummaryRef.current(null);
          onRouteStatusRef.current({
            loading: false,
            error: 'No road route returned between your location and this site.',
          });
          return;
        }

        const primaryRoute = routes[0];
        const newPolylines = primaryRoute.createPolylines();
        newPolylines.forEach((polyline) => {
          polyline.setOptions({
            strokeColor: '#0f766e',
            strokeOpacity: 0.95,
            strokeWeight: 6,
          });
          polyline.setMap(map);
        });
        polylinesRef.current = newPolylines;

        if (primaryRoute.viewport && typeof (map as { fitBounds?: (b: unknown) => void }).fitBounds === 'function') {
          (map as unknown as { fitBounds: (b: unknown) => void }).fitBounds(primaryRoute.viewport);
        }

        onRouteSummaryRef.current({
          distanceMeters: primaryRoute.distanceMeters ?? 0,
          durationMillis: primaryRoute.durationMillis ?? 0,
        });
        onRouteStatusRef.current({ loading: false, error: null });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;

        const msg = err instanceof Error ? err.message : String(err || '');
        if (
          msg.includes('RESOURCE_EXHAUSTED') ||
          msg.includes('OVER_QUERY_LIMIT') ||
          msg.includes('429')
        ) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }

        onRouteSummaryRef.current(null);
        onRouteStatusRef.current({
          loading: false,
          error: 'Route preview unavailable on this key — use Turn-by-Turn Google Maps Navigation below.',
        });
      });

    return () => {
      cancelled = true;
    };
  }, [routesLib, map, originLat, originLng, destLat, destLng, travelMode]);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, []);

  return null;
};

interface SiteVisitLiveMapPanelProps {
  listing: Listing;
  scheduledDate: string;
  scheduledTime: string;
  visitMode: string;
  agentName: string;
}

export const SiteVisitLiveMapPanel: React.FC<SiteVisitLiveMapPanelProps> = ({
  listing,
  scheduledDate,
  scheduledTime,
  visitMode,
  agentName,
}) => {
  const { language } = useLocale();
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;

  const [userGps, setUserGps] = useState<LatLngCoord | null>(null);
  const [liveTracking, setLiveTracking] = useState(false);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [travelMode, setTravelMode] = useState<SiteVisitTravelMode>('DRIVING');
  const [routeSummary, setRouteSummary] = useState<RouteDetails | null>(null);
  const [routeStatus, setRouteStatus] = useState<{ loading: boolean; error: string | null }>({
    loading: false,
    error: null,
  });

  const watchIdRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, []);

  const stopLiveWatch = () => {
    if (watchIdRef.current !== null && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setLiveTracking(false);
  };

  const activateLiveGps = () => {
    if (!('geolocation' in navigator)) {
      setGpsError('Browser GPS location is unavailable on this device.');
      return;
    }
    setGpsLoading(true);
    setGpsError(null);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nextCoord: LatLngCoord = {
          lat: Number(pos.coords.latitude.toFixed(5)),
          lng: Number(pos.coords.longitude.toFixed(5)),
        };
        setUserGps(nextCoord);
        setGpsLoading(false);
        setLiveTracking(true);

        if (watchIdRef.current !== null) {
          navigator.geolocation.clearWatch(watchIdRef.current);
        }
        watchIdRef.current = navigator.geolocation.watchPosition(
          (watchPos) => {
            const lat = Math.round(watchPos.coords.latitude * 400) / 400;
            const lng = Math.round(watchPos.coords.longitude * 400) / 400;
            setUserGps((prev) =>
              prev && prev.lat === lat && prev.lng === lng ? prev : { lat, lng }
            );
          },
          () => {
            // Keep initial GPS fix cleanly
          },
          { enableHighAccuracy: true, maximumAge: 15000, timeout: 10000 }
        );
      },
      () => {
        setGpsLoading(false);
        setGpsError(
          'Location permission denied. Tap "Open Turn-by-Turn in Google Maps" to navigate from any starting point.'
        );
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const directionsHref = userGps
    ? `https://www.google.com/maps/dir/?api=1&origin=${userGps.lat},${userGps.lng}&destination=${listing.lat},${listing.lng}&travelmode=${travelMode.toLowerCase()}`
    : `https://www.google.com/maps/dir/?api=1&destination=${listing.lat},${listing.lng}&travelmode=${travelMode.toLowerCase()}`;

  const shortLang = (language || 'en').split('-')[0];

  return (
    <div className="rounded-xl border border-emerald-300 bg-white overflow-hidden text-left shadow-sm">
      {/* Live Activation Header */}
      <div className="px-4 py-3 bg-emerald-50 border-b border-emerald-200 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 animate-pulse shrink-0" />
          <div>
            <div className="text-xs font-bold text-emerald-950 flex items-center gap-1.5">
              <Navigation className="w-3.5 h-3.5 text-emerald-700" />
              <span>Live Google Map Activated to Scheduled Location</span>
            </div>
            <div className="text-[11px] text-emerald-800">
              {listing.buildingName} ({listing.streetAddress}, {listing.city}) · {scheduledDate} · {scheduledTime}
            </div>
          </div>
        </div>

        <div className="text-[11px] font-mono text-emerald-900 bg-white px-2.5 py-1 rounded border border-emerald-200 tabular-nums">
          {listing.lat.toFixed(4)}, {listing.lng.toFixed(4)}
        </div>
      </div>

      {/* Controls Bar: Travel Mode + Live GPS Activation */}
      <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 bg-white p-0.5 rounded-lg border border-slate-200">
          {[
            { id: 'DRIVING' as const, label: 'Drive', icon: Car },
            { id: 'WALKING' as const, label: 'Walk', icon: Footprints },
            { id: 'TRANSIT' as const, label: 'Transit', icon: TrainFront },
          ].map((mode) => {
            const Icon = mode.icon;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => setTravelMode(mode.id)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md flex items-center gap-1 transition-colors ${
                  travelMode === mode.id
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{mode.label}</span>
              </button>
            );
          })}
        </div>

        {!liveTracking ? (
          <button
            type="button"
            disabled={gpsLoading}
            onClick={activateLiveGps}
            className="min-h-[36px] px-3 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg flex items-center gap-1.5 disabled:opacity-60"
          >
            {gpsLoading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Compass className="w-3.5 h-3.5" />
            )}
            <span>{gpsLoading ? 'Locating You...' : 'Activate Live GPS Route'}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={stopLiveWatch}
            className="min-h-[36px] px-3 py-1.5 text-xs font-semibold text-emerald-900 bg-emerald-100 border border-emerald-300 rounded-lg flex items-center gap-1.5"
          >
            <Radio className="w-3.5 h-3.5 text-emerald-700 animate-pulse" />
            <span>Live GPS Tracking Active (Tap to Pause)</span>
          </button>
        )}
      </div>

      {/* Live Map Viewport */}
      {apiKey ? (
        <div className="w-full h-64 sm:h-72 relative bg-slate-100">
          <APIProvider
            apiKey={apiKey}
            libraries={['marker', 'routes']}
            language={shortLang}
            region="US"
          >
            <GoogleMap
              defaultCenter={{ lat: listing.lat, lng: listing.lng }}
              defaultZoom={15}
              mapId="DEMO_MAP_ID"
              gestureHandling="greedy"
              internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
              style={{ width: '100%', height: '100%' }}
            >
              {/* Scheduled Property Destination Pin */}
              <AdvancedMarker
                position={{ lat: listing.lat, lng: listing.lng }}
                title={`${listing.buildingName} — ${visitMode} with ${agentName}`}
              >
                <Pin background="#0f766e" borderColor="#ffffff" glyphColor="#ffffff" />
              </AdvancedMarker>

              {/* User Live GPS Origin Pin */}
              {userGps && (
                <AdvancedMarker position={userGps} title="Your Live Location">
                  <div className="px-2 py-1 rounded-md bg-slate-900 text-white text-[10px] font-semibold border border-white shadow-md flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                    <span>You</span>
                  </div>
                </AdvancedMarker>
              )}

              {/* Live Routes API Polyline & Bounds Fitting */}
              {userGps && (
                <SiteVisitRouteOverlay
                  origin={userGps}
                  destination={{ lat: listing.lat, lng: listing.lng }}
                  travelMode={travelMode}
                  onRouteSummary={setRouteSummary}
                  onRouteStatus={setRouteStatus}
                />
              )}
            </GoogleMap>
          </APIProvider>
        </div>
      ) : (
        <div className="p-5 bg-slate-100 text-center space-y-2">
          <MapPin className="w-6 h-6 text-teal-700 mx-auto" />
          <div className="text-xs font-semibold text-slate-900">
            Destination Pin: {listing.streetAddress}, {listing.city}
          </div>
          <p className="text-[11px] text-slate-600">
            Interactive map tiles require VITE_GOOGLE_MAPS_API_KEY; use Live Turn-by-Turn Navigation below.
          </p>
        </div>
      )}

      {/* Route Telemetry & Turn-by-Turn Launch Footer */}
      <div className="px-4 py-3 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs text-slate-700 space-y-0.5">
          {routeStatus.loading && (
            <span className="inline-flex items-center gap-1.5 text-teal-700 font-medium">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Calculating live Google Maps route...</span>
            </span>
          )}
          {!routeStatus.loading && routeSummary && (
            <div className="font-semibold text-slate-900 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span className="font-mono tabular-nums">
                {(routeSummary.distanceMeters / 1000).toFixed(1)} km ·{' '}
                {Math.max(1, Math.round(routeSummary.durationMillis / 60000))} min ({travelMode.toLowerCase()})
              </span>
            </div>
          )}
          {!routeStatus.loading && !routeSummary && !gpsError && !routeStatus.error && (
            <span className="text-slate-600">
              Property pin locked for {visitMode} with <strong>{agentName}</strong>. Tap Activate Live GPS Route for live ETA.
            </span>
          )}
          {(gpsError || routeStatus.error) && (
            <span className="text-amber-800 text-[11px]">
              {gpsError || routeStatus.error}
            </span>
          )}
        </div>

        <a
          href={directionsHref}
          target="_blank"
          rel="noopener noreferrer"
          className="min-h-[38px] px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap"
        >
          <Navigation className="w-3.5 h-3.5" />
          <span>Open Turn-by-Turn in Google Maps</span>
          <ExternalLink className="w-3 h-3" />
        </a>
      </div>
    </div>
  );
};
