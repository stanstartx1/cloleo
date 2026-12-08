import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Loader2, MapPin } from 'lucide-react';
import { loadMapbox } from '../utils/mapboxLoader';
import { DEFAULT_MAP_CENTER, createMarkerElement, fitToLocations, toLngLat, upsertMarker, createDriverMarker, createCustomerMarker } from '../utils/mapboxMap';

const getMapStyle = (mapType) => {
  if (mapType === 'satellite' || mapType === 'hybrid') return 'mapbox://styles/mapbox/satellite-streets-v12';
  if (mapType === 'terrain') return 'mapbox://styles/mapbox/outdoors-v12';
  return 'mapbox://styles/mapbox/streets-v12';
};

const MapboxMap = ({
  driverLocation,
  customerLocation,
  pickupLocation = null,
  routeTarget = null,
  routePhase = null,
  showRoute = false,
  height = '300px',
  className = '',
  mapType = 'roadmap',
  followDriver = false,
  driverVehicleType = null, // Updated prop name
  routeGeometry = null, // New prop for OSRM route geometry
}) => {
  const mapRef = useRef(null);
  const mapInstance = useRef(null);
  const mapboxRef = useRef(null);
  const driverMarkerRef = useRef(null);
  const customerMarkerRef = useRef(null);
  const pickupMarkerRef = useRef(null);
  const routeSourceRef = useRef(null);
  const lastFitKeyRef = useRef(null);
  const [mapReady, setMapReady] = useState(false);
  const [error, setError] = useState(null);
  const previousDriverLocation = useRef(null);
  const previousCustomerLocation = useRef(null);
  const previousDriverVehicleType = useRef(null);

  useEffect(() => {
    loadMapbox()
      .then((mapboxgl) => {
        mapboxRef.current = mapboxgl;
        setMapReady(true);
      })
      .catch(() => setError('Erreur de chargement Mapbox'));
  }, []);

  const initializeMap = useCallback(() => {
    if (!mapReady || !mapRef.current || mapInstance.current) return;

    try {
      const center = driverLocation?.latitude != null && driverLocation?.longitude != null
        ? toLngLat(driverLocation)
        : routeTarget?.latitude != null && routeTarget?.longitude != null
        ? toLngLat(routeTarget)
        : customerLocation?.latitude != null && customerLocation?.longitude != null
        ? toLngLat(customerLocation)
        : toLngLat(DEFAULT_MAP_CENTER);

      mapInstance.current = new mapboxRef.current.Map({
        container: mapRef.current,
        style: getMapStyle(mapType),
        center,
        zoom: 14,
        pitch: 0,
        bearing: 0,
      });

      mapInstance.current.addControl(new mapboxRef.current.NavigationControl(), 'top-right');
      mapInstance.current.addControl(new mapboxRef.current.FullscreenControl(), 'top-right');
    } catch (err) {
      console.error('Mapbox init error:', err);
      setError('Erreur initialisation carte');
    }
  }, [mapReady, mapType, driverLocation, customerLocation, routeTarget]);

  useEffect(() => {
    initializeMap();
  }, [initializeMap]);

  // Keep Mapbox aligned with its container when a responsive layout or modal changes size.
  useEffect(() => {
    const container = mapRef.current;
    const map = mapInstance.current;
    if (!container || !map || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => map.resize());
    observer.observe(container);
    return () => observer.disconnect();
  }, [mapReady, error]);

  useEffect(() => {
    if (!mapInstance.current || driverLocation?.latitude == null || driverLocation?.longitude == null) return;

    // Skip if location hasn't changed significantly
    if (previousDriverLocation.current) {
      const latDiff = Math.abs(driverLocation.latitude - previousDriverLocation.current.latitude);
      const lngDiff = Math.abs(driverLocation.longitude - previousDriverLocation.current.longitude);
      if (latDiff < 0.0001 && lngDiff < 0.0001 && previousDriverVehicleType.current === driverVehicleType) {
        return; // Skip update if change is minimal
      }
    }

    console.log('🗺️ [MAP] Updating driver marker:', driverLocation, 'vehicle:', driverVehicleType);
    
    // Create custom driver marker based on vehicle type
    const driverElement = createDriverMarker(driverVehicleType, 'normal', true);
    
    upsertMarker(mapboxRef.current, mapInstance.current, driverMarkerRef, driverLocation, {
      element: driverElement,
      color: '#2563eb',
      title: 'Livreur',
    });

    // Keep the camera calm unless this map explicitly follows the driver.
    if (followDriver && driverLocation?.latitude && driverLocation?.longitude) {
      mapInstance.current.easeTo({
        center: toLngLat(driverLocation),
        duration: 700,
      });
    }

    previousDriverLocation.current = driverLocation;
    previousDriverVehicleType.current = driverVehicleType;
  }, [driverLocation, followDriver, driverVehicleType]);

  useEffect(() => {
    if (!mapInstance.current || customerLocation?.latitude == null || customerLocation?.longitude == null) return;

    // Skip if location hasn't changed significantly
    if (previousCustomerLocation.current) {
      const latDiff = Math.abs(customerLocation.latitude - previousCustomerLocation.current.latitude);
      const lngDiff = Math.abs(customerLocation.longitude - previousCustomerLocation.current.longitude);
      if (latDiff < 0.0001 && lngDiff < 0.0001) {
        return; // Skip update if change is minimal
      }
    }

    console.log('🗺️ [MAP] Updating customer marker:', customerLocation);
    
    // Create custom customer marker with person icon
    const customerElement = createCustomerMarker('normal', false);
    
    upsertMarker(mapboxRef.current, mapInstance.current, customerMarkerRef, customerLocation, {
      element: customerElement,
      color: '#ef4444',
      title: 'Client',
    });

    previousCustomerLocation.current = customerLocation;
  }, [customerLocation]);

  useEffect(() => {
    if (!mapInstance.current || pickupLocation?.latitude == null || pickupLocation?.longitude == null) return;
    const pickupElement = createMarkerElement('#f97316', pickupLocation.name || 'Point de retrait', 'normal', false, '📦');
    upsertMarker(mapboxRef.current, mapInstance.current, pickupMarkerRef, pickupLocation, {
      element: pickupElement,
      color: '#f97316',
      title: pickupLocation.name || 'Point de retrait',
    });
  }, [pickupLocation]);

  useEffect(() => {
    const target = routeTarget || (routePhase === 'pickup' ? null : customerLocation);
    if (!mapInstance.current || !showRoute || driverLocation?.latitude == null || driverLocation?.longitude == null || target?.latitude == null || target?.longitude == null) return;

    console.log('🗺️ [MAP] Drawing route from driver to target:', routePhase, driverLocation, target);
    console.log('🗺️ [MAP] Route geometry available:', !!routeGeometry);

    const drawRoute = () => {
      // Check if map is ready before drawing route
      if (!mapInstance.current || !mapInstance.current.getStyle) {
        console.warn('Map not ready for route drawing');
        return;
      }

      try {
        const map = mapInstance.current;

        const routeData = {
          type: 'Feature',
          properties: {},
          geometry: routeGeometry || {
            type: 'LineString',
            coordinates: [toLngLat(driverLocation), toLngLat(target)],
          },
        };
        const routeSource = map.getSource('delivery-route');
        if (routeSource) {
          routeSource.setData(routeData);
        } else {
          map.addSource('delivery-route', { type: 'geojson', data: routeData });
        }

        if (!map.getLayer('delivery-route')) {
          map.addLayer({
            id: 'delivery-route',
            type: 'line',
            source: 'delivery-route',
            layout: { 'line-join': 'round', 'line-cap': 'round' },
            paint: { 'line-color': '#3b82f6', 'line-width': 5, 'line-opacity': 0.8 },
          });
        }

        routeSourceRef.current = true;

        console.log('🗺️ [MAP] Fitting to locations');
        const fitKey = routePhase || 'delivery-route';
        if (lastFitKeyRef.current !== fitKey) {
          const cameraLocations = routePhase === 'pickup'
            ? [driverLocation, target, customerLocation].filter(Boolean)
            : [driverLocation, target];
          fitToLocations(mapboxRef.current, mapInstance.current, cameraLocations, {
            padding: mapRef.current?.clientWidth < 480
              ? { top: 28, bottom: 28, left: 28, right: 28 }
              : { top: 56, bottom: 56, left: 56, right: 56 },
            maxZoom: 15,
          });
          lastFitKeyRef.current = fitKey;
        }
      } catch (error) {
        console.error('🗺️ [MAP] Error drawing route:', error);
      }
    };

    // Add a small delay to ensure map is fully ready
    const timeoutId = setTimeout(() => {
      if (mapInstance.current && mapInstance.current.isStyleLoaded()) {
        drawRoute();
      } else if (mapInstance.current) {
        mapInstance.current.once('load', drawRoute);
      }
    }, 100);

    // Update previous values
    previousDriverLocation.current = driverLocation;
    previousCustomerLocation.current = customerLocation;

    return () => clearTimeout(timeoutId);
  }, [driverLocation, customerLocation, routeTarget, routePhase, showRoute, routeGeometry]);

  // Clean up route when showRoute becomes false
  useEffect(() => {
    if (!showRoute && routeSourceRef.current && mapInstance.current) {
      try {
        if (mapInstance.current.getLayer('delivery-route')) {
          mapInstance.current.removeLayer('delivery-route');
        }
        if (mapInstance.current.getSource('delivery-route')) {
          mapInstance.current.removeSource('delivery-route');
        }
        routeSourceRef.current = false;
        lastFitKeyRef.current = null;
        console.log('🗺️ [MAP] Route removed');
      } catch (error) {
        console.warn('Error removing route:', error);
      }
    }
  }, [showRoute]);

  useEffect(() => {
    return () => {
      if (mapInstance.current) {
        mapInstance.current.remove();
        mapInstance.current = null;
      }
    };
  }, []);

  if (error) {
    return (
      <div className={`bg-slate-700 flex flex-col items-center justify-center ${className}`} style={{ height }}>
        <MapPin className="w-12 h-12 text-slate-500 mb-2" />
        <p className="text-red-400 text-sm">{error}</p>
      </div>
    );
  }

  return (
    <div className="relative" style={{ height }}>
      <div
        ref={mapRef}
        className={`w-full h-full ${className}`}
        style={{ minHeight: height }}
        data-testid="mapbox-map"
      />
      {!mapReady && (
        <div className="absolute inset-0 bg-slate-700 flex flex-col items-center justify-center" style={{ height }}>
          <Loader2 className="w-8 h-8 animate-spin text-blue-400 mb-2" />
          <p className="text-slate-400 text-sm">Chargement de la carte...</p>
        </div>
      )}
    </div>
  );
};

export default MapboxMap;
