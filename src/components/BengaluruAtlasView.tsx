import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  Compass,
  ExternalLink,
  LocateFixed,
  Navigation,
  Play,
  Route as RouteIcon,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import {
  BENGALURU_BOUNDS,
  BENGALURU_CENTER,
  BENGALURU_DISTRICTS,
  findNearestBengaluruDistrict,
  formatRouteDistance,
  formatRouteDuration,
  type BengaluruDistrictPoint,
} from '../game/bengaluruLocations';
import { estimateBengaluruRouteDelay } from '../game/rules';
import type { TrafficMode } from '../game/types';

interface GroundedPlaceLink {
  title: string;
  uri: string;
  placeId?: string;
  reviewSnippets: string[];
}

interface SearchedPlaceMarker {
  title: string;
  address: string;
  lat: number;
  lng: number;
  rating?: number | null;
  mapsUri?: string | null;
}

interface RouteSummaryState {
  distanceMeters: number;
  durationMillis: number;
  originName: string;
  destinationName: string;
  travelMode: 'DRIVING' | 'TWO_WHEELER' | 'TRANSIT';
}

interface BengaluruAtlasViewProps {
  mapsApiKey: string;
  mapsKeyLoading: boolean;
  trafficMode: TrafficMode;
  onChangeTrafficMode: (mode: TrafficMode) => void;
  onDriveDistrict: (district: BengaluruDistrictPoint, customLabel?: string) => void;
}

function isQuotaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return (
    msg.includes('OVER_QUERY_LIMIT') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('QuotaExceededError') ||
    msg.includes('OverQuotaMapError') ||
    msg.includes('429')
  );
}

function renderFormattedMarkdown(text: string): React.ReactNode {
  const lines = text.split('\n');
  return (
    <div className="space-y-1.5 text-xs leading-relaxed text-stone-200">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) return <div key={idx} className="h-1" />;

        if (line.startsWith('### ') || line.startsWith('## ') || line.startsWith('# ')) {
          const clean = line.replace(/^#{1,3}\s+/, '');
          return (
            <h4 key={idx} className="text-xs font-extrabold text-yellow-300 pt-1">
              {clean.replace(/\*\*/g, '')}
            </h4>
          );
        }

        const isBullet = line.startsWith('- ') || line.startsWith('* ');
        const cleanLine = isBullet ? line.slice(2) : line;
        const segments = cleanLine.split(/(\*\*[^*]+\*\*)/g);

        return (
          <p key={idx} className={isBullet ? 'pl-3 relative' : undefined}>
            {isBullet && (
              <span className="absolute left-0 text-emerald-400 font-black">•</span>
            )}
            {segments.map((seg, sIdx) => {
              if (seg.startsWith('**') && seg.endsWith('**')) {
                return (
                  <strong key={sIdx} className="font-bold text-stone-50">
                    {seg.slice(2, -2)}
                  </strong>
                );
              }
              return <React.Fragment key={sIdx}>{seg}</React.Fragment>;
            })}
          </p>
        );
      })}
    </div>
  );
}

interface PlaceAutocompleteBoxProps {
  onSelectPlace: (place: SearchedPlaceMarker) => void;
  onError: (msg: string) => void;
}

const PlaceAutocompleteBox: React.FC<PlaceAutocompleteBoxProps> = ({
  onSelectPlace,
  onError,
}) => {
  const placesLib = useMapsLibrary('places');
  const map = useMap();
  const hostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!placesLib || !host) return;

    host.innerHTML = '';
    const autocompleteEl = new placesLib.PlaceAutocompleteElement({
      locationBias: BENGALURU_BOUNDS,
      includedRegionCodes: ['in'],
      placeholder: 'Search Bengaluru cafes, hubs...',
      internalUsageAttributionIds: ['gmp_mcp_codeassist_v1_aistudio'],
    });
    autocompleteEl.style.width = '100%';
    autocompleteEl.style.colorScheme = 'dark';

    const handleSelect = async (event: google.maps.places.PlacePredictionSelectEvent) => {
      try {
        const place = event.placePrediction.toPlace();
        await place.fetchFields({
          fields: [
            'displayName',
            'formattedAddress',
            'location',
            'viewport',
            'rating',
            'googleMapsURI',
          ],
        });

        if (!place.location) {
          onError('Selected place has no map coordinates.');
          return;
        }

        const lat = place.location.lat();
        const lng = place.location.lng();
        if (map) {
          if (place.viewport) {
            map.fitBounds(place.viewport);
          } else {
            map.panTo({ lat, lng });
            map.setZoom(15);
          }
        }

        onSelectPlace({
          title: place.displayName || 'Bengaluru Place',
          address: place.formattedAddress || 'Bengaluru, Karnataka',
          lat,
          lng,
          rating: place.rating,
          mapsUri: place.googleMapsURI,
        });
      } catch (err) {
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        onError(
          err instanceof Error ? err.message : 'Could not fetch place details.',
        );
      }
    };

    autocompleteEl.addEventListener('gmp-select', handleSelect);
    host.appendChild(autocompleteEl);

    return () => {
      autocompleteEl.removeEventListener('gmp-select', handleSelect);
      host.innerHTML = '';
    };
  }, [placesLib, map, onSelectPlace, onError]);

  return (
    <div className="space-y-1">
      <div className="flex items-center gap-1.5 text-[11px] font-bold text-stone-300 uppercase tracking-wider">
        <Search className="w-3.5 h-3.5 text-yellow-400" />
        <span>Live Places Search</span>
      </div>
      <div
        ref={hostRef}
        className="w-full min-h-[42px] rounded-xl border border-stone-700 bg-stone-900/90 overflow-hidden"
      />
    </div>
  );
};

interface RouteOverlayControllerProps {
  originLat: number;
  originLng: number;
  originName: string;
  destLat: number;
  destLng: number;
  destName: string;
  travelMode: 'DRIVING' | 'TWO_WHEELER' | 'TRANSIT';
  requestNonce: number;
  onComputed: (summary: RouteSummaryState | null) => void;
  onLoading: (loading: boolean) => void;
  onError: (msg: string | null) => void;
}

const RouteOverlayController: React.FC<RouteOverlayControllerProps> = ({
  originLat,
  originLng,
  originName,
  destLat,
  destLng,
  destName,
  travelMode,
  requestNonce,
  onComputed,
  onLoading,
  onError,
}) => {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');
  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const lastNonceRef = useRef<number>(0);

  useEffect(() => {
    if (!requestNonce || requestNonce === lastNonceRef.current || !routesLib || !map) {
      return;
    }
    lastNonceRef.current = requestNonce;

    let cancelled = false;
    polylinesRef.current.forEach((p) => p.setMap(null));
    polylinesRef.current = [];
    onError(null);
    onLoading(true);

    const sdkMode =
      routesLib.TravelMode[travelMode as keyof typeof routesLib.TravelMode] ??
      routesLib.TravelMode.DRIVING;

    routesLib.Route.computeRoutes({
      origin: { lat: originLat, lng: originLng },
      destination: { lat: destLat, lng: destLng },
      travelMode: sdkMode,
      fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
    })
      .then((res) => {
        if (cancelled) return;
        onLoading(false);
        const primaryRoute = res?.routes?.[0];
        if (!primaryRoute) {
          onComputed(null);
          onError('No route found between these Bengaluru locations.');
          return;
        }

        const polylines = primaryRoute.createPolylines({
          polylineOptions: {
            strokeColor: '#22d3ee',
            strokeOpacity: 0.92,
            strokeWeight: 6,
          },
        });
        polylines.forEach((line) => line.setMap(map));
        polylinesRef.current = polylines;

        if (primaryRoute.viewport) {
          map.fitBounds(primaryRoute.viewport, 60);
        }

        onComputed({
          distanceMeters: primaryRoute.distanceMeters ?? 0,
          durationMillis: primaryRoute.durationMillis ?? 0,
          originName,
          destinationName: destName,
          travelMode,
        });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        onLoading(false);
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        onComputed(null);
        onError(err instanceof Error ? err.message : 'Unable to compute route.');
      });

    return () => {
      cancelled = true;
    };
  }, [
    requestNonce,
    routesLib,
    map,
    originLat,
    originLng,
    originName,
    destLat,
    destLng,
    destName,
    travelMode,
    onComputed,
    onLoading,
    onError,
  ]);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, []);

  return null;
};

interface MapCameraSyncProps {
  focusPoint: { lat: number; lng: number; zoom?: number } | null;
}

const MapCameraSync: React.FC<MapCameraSyncProps> = ({ focusPoint }) => {
  const map = useMap();
  useEffect(() => {
    if (!map || !focusPoint) return;
    map.panTo({ lat: focusPoint.lat, lng: focusPoint.lng });
    if (focusPoint.zoom) {
      map.setZoom(focusPoint.zoom);
    }
  }, [map, focusPoint]);
  return null;
};

const QUICK_PROMPTS = [
  'Best filter coffee & Darshini stops near Indiranagar 100ft Rd',
  'Scenic driving stops & heritage spots near Cubbon Park and Vidhana Soudha',
  'Live hotspots and parking options near MG Road Metro Station',
  'Bypass routes & cafes around Silk Board and Koramangala',
];

export const BengaluruAtlasView: React.FC<BengaluruAtlasViewProps> = ({
  mapsApiKey,
  mapsKeyLoading,
  trafficMode,
  onChangeTrafficMode,
  onDriveDistrict,
}) => {
  const [drawerOpen, setDrawerOpen] = useState(true);
  const [panelTab, setPanelTab] = useState<'routes' | 'advisor'>('routes');

  const [selectedDistrict, setSelectedDistrict] = useState<BengaluruDistrictPoint>(
    BENGALURU_DISTRICTS[0],
  );
  const [infoTargetId, setInfoTargetId] = useState<string | null>(
    BENGALURU_DISTRICTS[0].id,
  );
  const [searchedPlace, setSearchedPlace] = useState<SearchedPlaceMarker | null>(null);
  const [focusPoint, setFocusPoint] = useState<{
    lat: number;
    lng: number;
    zoom?: number;
  } | null>(null);

  // Store AdvancedMarkerElement instances in a plain Record (NEVER use new Map()!)
  const markerNodesRef = useRef<
    Record<string, google.maps.marker.AdvancedMarkerElement | null>
  >({});

  // Route planner state
  const [originId, setOriginId] = useState<string>('vidhana-soudha');
  const [destId, setDestId] = useState<string>('indiranagar');
  const [travelMode, setTravelMode] = useState<'DRIVING' | 'TWO_WHEELER' | 'TRANSIT'>(
    'DRIVING',
  );
  const [routeNonce, setRouteNonce] = useState(0);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [routeSummary, setRouteSummary] = useState<RouteSummaryState | null>(null);
  const [placesError, setPlacesError] = useState<string | null>(null);

  // Maps Grounding Advisor state
  const [advisorQuery, setAdvisorQuery] = useState('');
  const [useDeviceGeo, setUseDeviceGeo] = useState(false);
  const [deviceCoords, setDeviceCoords] = useState<{ lat: number; lng: number } | null>(
    null,
  );
  const [advisorLoading, setAdvisorLoading] = useState(false);
  const [advisorError, setAdvisorError] = useState<string | null>(null);
  const [advisorResult, setAdvisorResult] = useState<{
    answer: string;
    places: GroundedPlaceLink[];
  } | null>(null);

  const originDistrict =
    BENGALURU_DISTRICTS.find((d) => d.id === originId) ?? BENGALURU_DISTRICTS[0];
  const destDistrict =
    destId === '__searched__' && searchedPlace
      ? {
          lat: searchedPlace.lat,
          lng: searchedPlace.lng,
          name: searchedPlace.title,
        }
      : (BENGALURU_DISTRICTS.find((d) => d.id === destId) ?? BENGALURU_DISTRICTS[2]);

  const handleSelectSearchedPlace = useCallback((place: SearchedPlaceMarker) => {
    setPlacesError(null);
    setSearchedPlace(place);
    const nearest = findNearestBengaluruDistrict(place.lat, place.lng);
    setSelectedDistrict(nearest);
    setDestId('__searched__');
    setInfoTargetId('__searched__');
    setFocusPoint({ lat: place.lat, lng: place.lng, zoom: 15 });
  }, []);

  const handleComputeRoute = () => {
    setRouteNonce((n) => n + 1);
  };

  const handleToggleGeo = () => {
    if (useDeviceGeo) {
      setUseDeviceGeo(false);
      return;
    }
    if (!navigator.geolocation) {
      setAdvisorError('Browser geolocation is unavailable; using selected district.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setDeviceCoords({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        });
        setUseDeviceGeo(true);
        setAdvisorError(null);
      },
      () => {
        setAdvisorError('Location permission denied; grounding near selected district.');
        setUseDeviceGeo(false);
      },
      { timeout: 6000 },
    );
  };

  const askMapsAdvisor = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || advisorLoading) return;

    setAdvisorQuery(trimmed);
    setAdvisorLoading(true);
    setAdvisorError(null);

    try {
      const coords =
        useDeviceGeo && deviceCoords
          ? deviceCoords
          : { lat: selectedDistrict.lat, lng: selectedDistrict.lng };

      const res = await fetch('/api/maps-grounding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: trimmed,
          lat: coords.lat,
          lng: coords.lng,
          district: selectedDistrict.name,
        }),
      });

      const payload = (await res.json()) as {
        answer?: string;
        places?: GroundedPlaceLink[];
        error?: string;
        status?: string;
      };

      if (!res.ok) {
        setAdvisorError(payload.error || 'Could not reach Maps Grounding service.');
        setAdvisorLoading(false);
        return;
      }

      setAdvisorResult({
        answer: payload.answer || '',
        places: Array.isArray(payload.places) ? payload.places : [],
      });
    } catch (err) {
      setAdvisorError(
        err instanceof Error ? err.message : 'Network error querying City Advisor.',
      );
    } finally {
      setAdvisorLoading(false);
    }
  };

  const activeInfoDistrict =
    BENGALURU_DISTRICTS.find((d) => d.id === infoTargetId) ?? null;

  return (
    <section
      data-testid="bengaluru-atlas-view"
      className="absolute inset-0 z-20 bg-stone-950 text-stone-100"
    >
      {/* Full-Viewport Live Google Map */}
      {mapsApiKey ? (
        <APIProvider
          apiKey={mapsApiKey}
          libraries={['places', 'routes', 'marker']}
          language="en"
          region="IN"
        >
          <div className="w-full h-full">
            <GoogleMap
              mapId="DEMO_MAP_ID"
              defaultCenter={BENGALURU_CENTER}
              defaultZoom={12}
              gestureHandling="greedy"
              disableDefaultUI={false}
              mapTypeControl={false}
              streetViewControl={false}
              fullscreenControl={false}
              internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
              style={{ width: '100%', height: '100%' }}
            >
              <MapCameraSync focusPoint={focusPoint} />

              <RouteOverlayController
                originLat={originDistrict.lat}
                originLng={originDistrict.lng}
                originName={originDistrict.name}
                destLat={destDistrict.lat}
                destLng={destDistrict.lng}
                destName={destDistrict.name}
                travelMode={travelMode}
                requestNonce={routeNonce}
                onComputed={setRouteSummary}
                onLoading={setRouteLoading}
                onError={setRouteError}
              />

              {BENGALURU_DISTRICTS.map((district) => {
                const isSelected = selectedDistrict.id === district.id;
                return (
                  <AdvancedMarker
                    key={district.id}
                    ref={(node) => {
                      markerNodesRef.current[district.id] = node;
                    }}
                    position={{ lat: district.lat, lng: district.lng }}
                    title={district.name}
                    onClick={() => {
                      setSelectedDistrict(district);
                      setInfoTargetId(district.id);
                      setFocusPoint({ lat: district.lat, lng: district.lng, zoom: 14 });
                    }}
                  >
                    <Pin
                      background={district.pinColor}
                      borderColor={isSelected ? '#facc15' : '#0f172a'}
                      glyphColor="#ffffff"
                      scale={isSelected ? 1.25 : 1.0}
                    >
                      <span className="text-[10px] font-black">{district.glyph}</span>
                    </Pin>
                  </AdvancedMarker>
                );
              })}

              {searchedPlace && (
                <AdvancedMarker
                  ref={(node) => {
                    markerNodesRef.current.__searched__ = node;
                  }}
                  position={{ lat: searchedPlace.lat, lng: searchedPlace.lng }}
                  title={searchedPlace.title}
                  onClick={() => setInfoTargetId('__searched__')}
                >
                  <Pin
                    background="#facc15"
                    borderColor="#09090b"
                    glyphColor="#09090b"
                    scale={1.25}
                  />
                </AdvancedMarker>
              )}

              {activeInfoDistrict && markerNodesRef.current[activeInfoDistrict.id] && (
                <InfoWindow
                  anchor={markerNodesRef.current[activeInfoDistrict.id]}
                  maxWidth={260}
                  onCloseClick={() => setInfoTargetId(null)}
                >
                  <div className="p-1 text-stone-900 space-y-1.5">
                    <div className="text-xs font-black text-stone-950">
                      {activeInfoDistrict.name}
                    </div>
                    <div className="text-[11px] font-semibold text-emerald-700">
                      {activeInfoDistrict.kannadaName}
                    </div>
                    <p className="text-[11px] text-stone-700 leading-snug">
                      {activeInfoDistrict.summary}
                    </p>
                    <div className="flex gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => onDriveDistrict(activeInfoDistrict)}
                        className="flex-1 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white px-2.5 py-1.5 text-[11px] font-extrabold cursor-pointer"
                      >
                        Drive in 3D
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDestId(activeInfoDistrict.id);
                          setDrawerOpen(true);
                          setPanelTab('routes');
                        }}
                        className="rounded-lg border border-stone-300 bg-stone-100 hover:bg-stone-200 text-stone-800 px-2 py-1.5 text-[11px] font-bold cursor-pointer"
                      >
                        Set Goal
                      </button>
                    </div>
                  </div>
                </InfoWindow>
              )}

              {infoTargetId === '__searched__' &&
                searchedPlace &&
                markerNodesRef.current.__searched__ && (
                  <InfoWindow
                    anchor={markerNodesRef.current.__searched__}
                    maxWidth={260}
                    onCloseClick={() => setInfoTargetId(null)}
                  >
                    <div className="p-1 text-stone-900 space-y-1.5">
                      <div className="text-xs font-black text-stone-950">
                        {searchedPlace.title}
                      </div>
                      <div className="text-[11px] text-stone-700">
                        {searchedPlace.address}
                      </div>
                      {typeof searchedPlace.rating === 'number' && (
                        <div className="text-[11px] font-bold text-amber-700">
                          Rating: {searchedPlace.rating.toFixed(1)} ★
                        </div>
                      )}
                      <div className="flex gap-1.5 pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            onDriveDistrict(
                              findNearestBengaluruDistrict(
                                searchedPlace.lat,
                                searchedPlace.lng,
                              ),
                              searchedPlace.title,
                            )
                          }
                          className="flex-1 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white px-2.5 py-1.5 text-[11px] font-extrabold cursor-pointer"
                        >
                          Drive Nearby in 3D
                        </button>
                        {searchedPlace.mapsUri && (
                          <a
                            href={searchedPlace.mapsUri}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="rounded-lg border border-stone-300 bg-stone-100 hover:bg-stone-200 text-stone-800 px-2 py-1.5 text-[11px] font-bold"
                          >
                            Maps
                          </a>
                        )}
                      </div>
                    </div>
                  </InfoWindow>
                )}

              {/* Places Autocomplete mounted safely inside APIProvider */}
              {drawerOpen && panelTab === 'routes' && (
                <div className="hidden" aria-hidden="true" />
              )}
            </GoogleMap>
          </div>

          {/* Drawer Toggle Button when collapsed */}
          {!drawerOpen && (
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="absolute top-16 left-4 z-30 rounded-xl border border-stone-700 px-3.5 py-2 text-xs font-extrabold text-yellow-300 shadow-2xl flex items-center gap-2 cursor-pointer"
              style={{ backgroundColor: 'rgba(14, 18, 24, 0.94)' }}
            >
              <Compass className="w-4 h-4" />
              <span>Open Atlas & Advisor</span>
            </button>
          )}

          {/* Left Collapsible Atlas & Maps Grounding Drawer */}
          {drawerOpen && (
            <aside
              data-testid="atlas-drawer"
              className="absolute top-16 left-3 bottom-3 z-30 w-[calc(100vw-1.5rem)] sm:w-[390px] rounded-2xl border border-stone-700/90 shadow-2xl flex flex-col overflow-hidden"
              style={{ backgroundColor: 'rgba(14, 18, 24, 0.94)' }}
            >
              {/* Drawer Header */}
              <div className="px-4 py-3 border-b border-stone-800 flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-black text-yellow-400 tracking-wide uppercase">
                    Bengaluru Live Atlas
                  </h2>
                  <p className="text-[11px] text-stone-400">
                    Explore corridors, compute routes & teleport to 3D Drive
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Collapse Atlas Panel"
                  className="rounded-lg border border-stone-700 p-1.5 text-stone-300 hover:text-white hover:border-stone-500 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Drawer Mode Tabs */}
              <div className="grid grid-cols-2 gap-1.5 p-2.5 border-b border-stone-800">
                <button
                  type="button"
                  data-testid="atlas-tab-routes"
                  onClick={() => setPanelTab('routes')}
                  className={`py-2 px-2.5 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                    panelTab === 'routes'
                      ? 'bg-emerald-700 text-yellow-300 border border-yellow-400/60'
                      : 'bg-stone-900 text-stone-300 hover:bg-stone-800'
                  }`}
                >
                  <RouteIcon className="w-3.5 h-3.5" />
                  <span>Places & Routes</span>
                </button>
                <button
                  type="button"
                  data-testid="atlas-tab-advisor"
                  onClick={() => setPanelTab('advisor')}
                  className={`py-2 px-2.5 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                    panelTab === 'advisor'
                      ? 'bg-emerald-700 text-yellow-300 border border-yellow-400/60'
                      : 'bg-stone-900 text-stone-300 hover:bg-stone-800'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>City Advisor</span>
                </button>
              </div>

              {/* Drawer Body */}
              <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
                {panelTab === 'routes' ? (
                  <>
                    <PlaceAutocompleteBox
                      onSelectPlace={handleSelectSearchedPlace}
                      onError={setPlacesError}
                    />
                    {placesError && (
                      <div className="rounded-xl border border-red-700/70 bg-red-950/70 px-3 py-2 text-xs text-red-200">
                        {placesError}
                      </div>
                    )}

                    {/* District Quick Jump Strip */}
                    <div className="space-y-1">
                      <div className="text-[11px] font-bold text-stone-300 uppercase tracking-wider">
                        3D Simulator Districts
                      </div>
                      <div className="grid grid-cols-2 gap-1">
                        {BENGALURU_DISTRICTS.map((d) => {
                          const active = selectedDistrict.id === d.id;
                          return (
                            <button
                              key={d.id}
                              type="button"
                              onClick={() => {
                                setSelectedDistrict(d);
                                setInfoTargetId(d.id);
                                setFocusPoint({ lat: d.lat, lng: d.lng, zoom: 14 });
                              }}
                              className={`text-left rounded-lg px-2 py-1.5 border transition-colors cursor-pointer ${
                                active
                                  ? 'border-yellow-400 bg-emerald-950/80'
                                  : 'border-stone-800 bg-stone-900/70 hover:border-stone-600'
                              }`}
                            >
                              <div className="flex items-center gap-1.5">
                                <span
                                  className="w-2 h-2 rounded-full shrink-0"
                                  style={{ backgroundColor: d.pinColor }}
                                />
                                <span className="text-[11px] font-extrabold text-stone-100 truncate">
                                  {d.name.split('&')[0].trim()}
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Selected District Drive CTA */}
                    <div className="rounded-xl border border-emerald-700/70 bg-emerald-950/40 p-2.5 space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-xs font-black text-stone-50">
                            {selectedDistrict.name}
                          </div>
                          <div className="text-[11px] text-emerald-300 font-semibold">
                            {selectedDistrict.kannadaName}
                          </div>
                        </div>
                        <button
                          type="button"
                          data-testid="drive-district-3d-btn"
                          onClick={() => onDriveDistrict(selectedDistrict)}
                          className="shrink-0 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-stone-950 px-3 py-1.5 text-xs font-black flex items-center gap-1 cursor-pointer shadow"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                          <span>Drive in 3D</span>
                        </button>
                      </div>
                      <p className="text-[11px] text-stone-300 leading-snug">
                        {selectedDistrict.summary}
                      </p>
                    </div>

                    {/* Live Route Calculator */}
                    <div className="rounded-xl border border-stone-800 bg-stone-900/70 p-2.5 space-y-2">
                      <div className="flex items-center gap-1.5 text-[11px] font-bold text-stone-300 uppercase tracking-wider">
                        <Navigation className="w-3.5 h-3.5 text-cyan-400" />
                        <span>Live Route Planner</span>
                      </div>

                      <div className="space-y-2">
                        <label className="block">
                          <span className="text-[10px] font-bold uppercase text-stone-400">
                            Origin
                          </span>
                          <select
                            value={originId}
                            onChange={(e) => setOriginId(e.target.value)}
                            className="mt-0.5 w-full rounded-lg border border-stone-700 bg-stone-950 px-2.5 py-1.5 text-xs text-stone-100"
                          >
                            {BENGALURU_DISTRICTS.map((d) => (
                              <option key={d.id} value={d.id}>
                                {d.name}
                              </option>
                            ))}
                          </select>
                        </label>

                        <label className="block">
                          <span className="text-[10px] font-bold uppercase text-stone-400">
                            Destination
                          </span>
                          <select
                            value={destId}
                            onChange={(e) => setDestId(e.target.value)}
                            className="mt-0.5 w-full rounded-lg border border-stone-700 bg-stone-950 px-2.5 py-1.5 text-xs text-stone-100"
                          >
                            {searchedPlace && (
                              <option value="__searched__">
                                Searched: {searchedPlace.title}
                              </option>
                            )}
                            {BENGALURU_DISTRICTS.map((d) => (
                              <option key={d.id} value={d.id}>
                                {d.name}
                              </option>
                            ))}
                          </select>
                        </label>

                        <div className="grid grid-cols-3 gap-1.5">
                          {(
                            [
                              { id: 'DRIVING', label: 'Car' },
                              { id: 'TWO_WHEELER', label: '2-Wheeler' },
                              { id: 'TRANSIT', label: 'Metro/Bus' },
                            ] as const
                          ).map((m) => (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => setTravelMode(m.id)}
                              className={`py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer ${
                                travelMode === m.id
                                  ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                                  : 'bg-stone-950 border-stone-700 text-stone-400 hover:text-stone-200'
                              }`}
                            >
                              {m.label}
                            </button>
                          ))}
                        </div>

                        <div>
                          <div className="text-[10px] font-bold uppercase text-stone-400 mb-1">
                            Peak-Hour Traffic Simulator
                          </div>
                          <div className="grid grid-cols-4 gap-1">
                            {(
                              [
                                { id: 'auto', label: 'Auto' },
                                { id: 'off-peak', label: 'Clear' },
                                { id: 'moderate', label: 'Mod' },
                                { id: 'peak-jam', label: 'Peak' },
                              ] as const
                            ).map((tm) => (
                              <button
                                key={tm.id}
                                type="button"
                                onClick={() => onChangeTrafficMode(tm.id)}
                                className={`py-1 rounded-lg text-[10px] font-extrabold border cursor-pointer ${
                                  trafficMode === tm.id
                                    ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                                    : 'bg-stone-950 border-stone-700 text-stone-400 hover:text-stone-200'
                                }`}
                              >
                                {tm.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <button
                          type="button"
                          data-testid="compute-route-btn"
                          onClick={handleComputeRoute}
                          disabled={routeLoading}
                          className="w-full rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-60 text-stone-950 font-black text-xs py-2 cursor-pointer"
                        >
                          {routeLoading ? 'Computing Route...' : 'Compute Live Route'}
                        </button>
                      </div>

                      {routeError && (
                        <div className="rounded-lg border border-red-700/70 bg-red-950/70 px-2.5 py-1.5 text-[11px] text-red-200">
                          {routeError}
                        </div>
                      )}

                      {routeSummary && (() => {
                        const delayInfo = estimateBengaluruRouteDelay({
                          originId,
                          destId,
                          baseDurationMillis: routeSummary.durationMillis,
                          trafficMode,
                        });
                        return (
                          <div
                            data-testid="route-summary-card"
                            className="rounded-lg border border-cyan-700/70 bg-cyan-950/40 p-2.5 space-y-1.5"
                          >
                            <div className="flex items-center justify-between text-xs font-black text-cyan-200 tabular-nums">
                              <span>{formatRouteDistance(routeSummary.distanceMeters)}</span>
                              <span>
                                {formatRouteDuration(delayInfo.adjustedDurationMillis)}{' '}
                                <span className="text-[10px] font-bold text-stone-400">
                                  (Base {formatRouteDuration(routeSummary.durationMillis)})
                                </span>
                              </span>
                            </div>
                            <div className="flex items-center justify-between text-[11px]">
                              <span
                                className={`font-extrabold ${
                                  delayInfo.congestionLabel === 'Heavy Peak Jam'
                                    ? 'text-red-300'
                                    : delayInfo.congestionLabel === 'Moderate'
                                      ? 'text-amber-300'
                                      : 'text-emerald-300'
                                }`}
                              >
                                {delayInfo.congestionLabel} (+{formatRouteDuration(delayInfo.delayMillis)})
                              </span>
                            </div>
                            <div className="text-[10px] text-amber-200/90">
                              {delayInfo.incidentNote}
                            </div>
                            <div className="text-[11px] text-stone-300 truncate">
                              {routeSummary.originName} → {routeSummary.destinationName}
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  </>
                ) : (
                  /* City Advisor: Gemini Maps Grounding */
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-stone-300">
                        Grounded near {useDeviceGeo ? 'My GPS' : selectedDistrict.name.split('&')[0].trim()}
                      </span>
                      <button
                        type="button"
                        onClick={handleToggleGeo}
                        className={`rounded-lg border px-2 py-1 text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                          useDeviceGeo
                            ? 'border-emerald-400 bg-emerald-950 text-emerald-200'
                            : 'border-stone-700 bg-stone-900 text-stone-300 hover:border-stone-500'
                        }`}
                      >
                        <LocateFixed className="w-3 h-3" />
                        <span>{useDeviceGeo ? 'Using GPS' : 'Use My Location'}</span>
                      </button>
                    </div>

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void askMapsAdvisor(advisorQuery);
                      }}
                      className="flex gap-1.5"
                    >
                      <input
                        type="text"
                        data-testid="advisor-input"
                        value={advisorQuery}
                        onChange={(e) => setAdvisorQuery(e.target.value)}
                        placeholder="Ask about Bengaluru eateries, hubs, traffic..."
                        className="flex-1 rounded-xl border border-stone-700 bg-stone-950 px-3 py-2 text-xs text-stone-100 placeholder:text-stone-500 focus:outline-none focus:border-yellow-400"
                      />
                      <button
                        type="submit"
                        data-testid="advisor-submit-btn"
                        disabled={advisorLoading || !advisorQuery.trim()}
                        className="rounded-xl bg-yellow-400 hover:bg-yellow-300 disabled:opacity-50 text-stone-950 px-3 py-2 text-xs font-black cursor-pointer"
                      >
                        {advisorLoading ? '...' : 'Ask'}
                      </button>
                    </form>

                    <div className="space-y-1.5">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-stone-400">
                        Quick Questions
                      </div>
                      <div className="flex flex-col gap-1.5">
                        {QUICK_PROMPTS.map((q) => (
                          <button
                            key={q}
                            type="button"
                            onClick={() => void askMapsAdvisor(q)}
                            className="text-left rounded-xl border border-stone-800 bg-stone-900/80 hover:border-yellow-400/70 px-2.5 py-2 text-[11px] text-stone-200 cursor-pointer"
                          >
                            {q}
                          </button>
                        ))}
                      </div>
                    </div>

                    {advisorError && (
                      <div className="rounded-xl border border-red-700/70 bg-red-950/70 px-3 py-2 text-xs text-red-200">
                        {advisorError}
                      </div>
                    )}

                    {advisorLoading && (
                      <div className="rounded-xl border border-stone-800 bg-stone-900/80 p-3 text-xs text-yellow-300 font-semibold">
                        Querying Google Maps Grounding for Bengaluru...
                      </div>
                    )}

                    {advisorResult && !advisorLoading && (
                      <div
                        data-testid="advisor-response"
                        className="rounded-xl border border-stone-700/80 bg-stone-900/90 p-3 space-y-3"
                      >
                        {renderFormattedMarkdown(advisorResult.answer)}

                        {advisorResult.places.length > 0 && (
                          <div className="pt-2 border-t border-stone-800 space-y-2">
                            <div className="text-[10px] font-black uppercase tracking-wider text-emerald-300">
                              Verified Google Maps Places ({advisorResult.places.length})
                            </div>
                            <div className="space-y-1.5">
                              {advisorResult.places.map((p, idx) => (
                                <a
                                  key={`${p.uri}-${idx}`}
                                  href={p.uri}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="block rounded-lg border border-stone-700/80 bg-stone-950/80 hover:border-yellow-400 px-2.5 py-2 space-y-1"
                                >
                                  <div className="flex items-center justify-between gap-2 text-xs font-bold text-yellow-300">
                                    <span className="truncate">{p.title}</span>
                                    <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                                  </div>
                                  {p.reviewSnippets.map((snip, sIdx) => (
                                    <p
                                      key={sIdx}
                                      className="text-[11px] text-stone-400 italic line-clamp-2"
                                    >
                                      “{snip}”
                                    </p>
                                  ))}
                                </a>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </aside>
          )}
        </APIProvider>
      ) : (
        /* Graceful fallback while Maps key loads or if unavailable locally */
        <div className="w-full h-full flex items-center justify-center p-6">
          <div className="max-w-lg w-full rounded-2xl border border-stone-700 bg-stone-900 p-6 space-y-4 shadow-2xl">
            <h2 className="text-lg font-black text-yellow-400">
              {mapsKeyLoading ? 'Loading Bengaluru Atlas...' : 'Bengaluru Districts & Advisor'}
            </h2>
            <p className="text-xs text-stone-300 leading-relaxed">
              {mapsKeyLoading
                ? 'Connecting to Google Maps Platform...'
                : 'Live map tiles require a provisioned Google Maps API key in runtime secrets. You can still jump into any 3D Bengaluru district below.'}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {BENGALURU_DISTRICTS.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => onDriveDistrict(d)}
                  className="text-left rounded-xl border border-stone-700 bg-stone-950 hover:border-yellow-400 p-3 cursor-pointer"
                >
                  <div className="text-xs font-extrabold text-stone-100">{d.name}</div>
                  <div className="text-[11px] text-emerald-300 mt-0.5">Drive in 3D →</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
