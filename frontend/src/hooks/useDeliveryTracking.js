import { useState, useEffect, useCallback, useRef } from 'react';
import { API_URL } from '../config/api';
import axios from 'axios';

export const useDeliveryTracking = (orderId, token) => {
  const [trackingData, setTrackingData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const hasLoadedRef = useRef(false);
  const requestInFlightRef = useRef(false);
  const activeRequestRef = useRef(null);

  const fetchTrackingData = useCallback(async () => {
    if (!orderId || requestInFlightRef.current) return;

    const controller = new AbortController();
    activeRequestRef.current = controller;
    try {
      requestInFlightRef.current = true;
      if (!hasLoadedRef.current) setLoading(true);
      const headers = token ? { Authorization: `Bearer ${token}` } : {};
      const response = await axios.get(`${API_URL}/delivery/tracking/${orderId}`, { headers, signal: controller.signal });
      setTrackingData(response.data);
      hasLoadedRef.current = true;
      setError(null);
    } catch (err) {
      if (!axios.isCancel(err)) {
        console.error('❌ [DELIVERY TRACKING] Error fetching tracking data:', err);
        setError('Erreur lors du chargement du suivi');
      }
    } finally {
      if (activeRequestRef.current === controller) {
        requestInFlightRef.current = false;
        setLoading(false);
        activeRequestRef.current = null;
      }
    }
  }, [orderId, token]);

  // Initial fetch
  useEffect(() => {
    activeRequestRef.current?.abort();
    hasLoadedRef.current = false;
    requestInFlightRef.current = false;
    setTrackingData(null);
    fetchTrackingData();
    return () => {
      activeRequestRef.current?.abort();
      activeRequestRef.current = null;
      requestInFlightRef.current = false;
    };
  }, [fetchTrackingData]);

  // WebSocket location updates keep the marker live; poll less often for route and ETA refreshes.
  useEffect(() => {
    const interval = setInterval(() => {
      fetchTrackingData();
    }, 10000);

    return () => {
      clearInterval(interval);
    };
  }, [fetchTrackingData]);

  // Refresh tracking data manually
  const refresh = useCallback(() => {
    fetchTrackingData();
  }, [fetchTrackingData]);

  return {
    trackingData,
    loading,
    error,
    refresh,
    route: trackingData?.route,
    progress: trackingData?.progress,
    driverLocation: trackingData?.driver_location,
    destination: trackingData?.destination,
    pickupLocation: trackingData?.pickup_location,
    routeTarget: trackingData?.route_target,
    routePhase: trackingData?.route_phase,
    status: trackingData?.status
  };
};
