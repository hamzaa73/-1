import React, { FC, useEffect, useRef, useState, useMemo } from 'react';
import { Booking, LatLngTuple } from '../types';
import { useLocalization } from '../App';

declare const L: any; // Using Leaflet from CDN

// Helper to validate coordinates
const isValidLatLngTuple = (coord: any): coord is LatLngTuple => {
    return Array.isArray(coord) && coord.length === 2 && typeof coord[0] === 'number' && typeof coord[1] === 'number';
};

interface ClientActiveTripViewProps {
    trip: Booking;
}

const ClientActiveTripView: FC<ClientActiveTripViewProps> = ({ trip }) => {
    const { t } = useLocalization();
    const mapContainerRef = useRef<HTMLDivElement>(null);
    const mapRef = useRef<any>(null);
    const driverMarkerRef = useRef<any>(null);
    const staticLayersRef = useRef<any[]>([]); // For pins and route
    
    const [driverPosition, setDriverPosition] = useState<LatLngTuple | null>(null);
    const [driverStatus, setDriverStatus] = useState<Booking['status'] | null>(trip.status);

    const driverIcon = useMemo(() => L.divIcon({
        html: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" class="w-8 h-8 text-blue-600 drop-shadow-lg"><path d="M20 8h-3V4H3c-1.1 0-2 .9-2 2v11h2c0 1.66 1.34 3 3 3s3-1.34 3-3h6c0 1.66 1.34 3 3 3s3-1.34 3-3h2v-5l-3-4zM6 18.5c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5S6.83 18.5 6 18.5zm12 0c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5S18.83 18.5 18 18.5zM17 12H3V6h10v4h4l3 4z"/></svg>`,
        className: 'custom-leaflet-icon transition-all duration-1000 ease-linear',
        iconSize: [32, 32],
        iconAnchor: [16, 16],
    }), []);
    
    // Effect to initialize map instance
    useEffect(() => {
        if (mapContainerRef.current && !mapRef.current) {
            mapRef.current = L.map(mapContainerRef.current, { zoomControl: false }).setView([15.3694, 44.1910], 7);
            L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png').addTo(mapRef.current);
        }
        
        return () => {
            if (mapRef.current) {
                mapRef.current.remove();
                mapRef.current = null;
            }
        };
    }, []);

    // Effect for polling driver's location from localStorage
    useEffect(() => {
        const updatePosition = () => {
            const data = localStorage.getItem("driver_location");
            if (data) {
                try {
                    const parsedData = JSON.parse(data);
                    setDriverStatus(parsedData?.driver_status || null);
                    if (parsedData?.driver_active && parsedData.driver_lat && parsedData.driver_lng) {
                        const newPos: LatLngTuple = [parsedData.driver_lat, parsedData.driver_lng];
                        setDriverPosition(newPos);
                    }
                } catch(e) {
                    console.error("Failed to parse driver location", e);
                }
            }
        };
        
        updatePosition(); // Initial read to get the starting position instantly
        const trackingInterval = setInterval(updatePosition, 2000); // Poll every 2 seconds
        
        return () => clearInterval(trackingInterval);
    }, []);

    // Effect for drawing static map elements (pins, route)
    useEffect(() => {
        const map = mapRef.current;
        if (!map || !isValidLatLngTuple(trip.pickup) || !isValidLatLngTuple(trip.drop)) return;

        staticLayersRef.current.forEach(layer => map.removeLayer(layer));
        staticLayersRef.current = [];

        const pickupIcon = L.divIcon({ html: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" class="w-8 h-8 text-green-600 drop-shadow-md"><path fill-rule="evenodd" d="M12 2.25c-3.96 0-7.25 3.29-7.25 7.25 0 4.5 7.25 11.25 7.25 11.25s7.25-6.75 7.25-11.25C19.25 5.54 15.96 2.25 12 2.25zm0 9.75a2.5 2.5 0 100-5 2.5 2.5 0 000 5z" clip-rule="evenodd"></path></svg>`, className: 'custom-leaflet-icon', iconSize: [32, 32], iconAnchor: [16, 32] });
        const dropIcon = L.divIcon({ html: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" class="w-8 h-8 text-red-600 drop-shadow-md"><path fill-rule="evenodd" d="M12 2.25c-3.96 0-7.25 3.29-7.25 7.25 0 4.5 7.25 11.25 7.25 11.25s7.25-6.75 7.25-11.25C19.25 5.54 15.96 2.25 12 2.25zm0 9.75a2.5 2.5 0 100-5 2.5 2.5 0 000 5z" clip-rule="evenodd"></path></svg>`, className: 'custom-leaflet-icon', iconSize: [32, 32], iconAnchor: [16, 32] });
        
        const pMarker = L.marker(trip.pickup, { icon: pickupIcon }).addTo(map);
        const dMarker = L.marker(trip.drop, { icon: dropIcon }).addTo(map);
        staticLayersRef.current.push(pMarker, dMarker);

        if (trip.route) {
            const routeLine = L.polyline(trip.route, { color: '#2563eb', weight: 5, opacity: 0.8 }).addTo(map);
            staticLayersRef.current.push(routeLine);
        }
    }, [trip]);


    // Effect for updating the dynamic driver marker and map view
    useEffect(() => {
        const map = mapRef.current;
        if (!map) return;

        // Create or update driver marker
        if (driverPosition) {
            if (!driverMarkerRef.current) {
                driverMarkerRef.current = L.marker(driverPosition, { icon: driverIcon, zIndexOffset: 1000 }).addTo(map);
            } else {
                driverMarkerRef.current.setLatLng(driverPosition);
            }
        }
        
        // Update map bounds to fit everything dynamically
        const bounds = L.latLngBounds([]);
        if (isValidLatLngTuple(trip.pickup)) bounds.extend(trip.pickup);
        if (isValidLatLngTuple(trip.drop)) bounds.extend(trip.drop);
        if (driverPosition) bounds.extend(driverPosition);
        
        if (bounds.isValid() && (bounds.getNorthEast().lat !== bounds.getSouthWest().lat || bounds.getNorthEast().lng !== bounds.getSouthWest().lng)) {
            map.fitBounds(bounds.pad(0.3), { animate: true, duration: 1.0, maxZoom: 16 });
        } else if (driverPosition) {
            map.setView(driverPosition, 15);
        }

    }, [driverPosition, trip, driverIcon]);


    const getStatusInfo = () => {
        switch (driverStatus) {
            case 'accepted':
                return { text: t('driverOnTheWay'), color: 'bg-blue-600', icon: '🚙' };
            case 'arrived':
                return { text: 'Driver has Arrived', color: 'bg-yellow-500', icon: '📍' };
            case 'in_progress':
                return { text: t('tripInProgress'), color: 'bg-green-600', icon: '🚚' };
            default:
                return { text: t('waitingForDriver'), color: 'bg-slate-500', icon: '⌛' };
        }
    };
    const statusInfo = getStatusInfo();

    return (
        <main className="flex-1 flex flex-col">
             <div className="relative flex-1">
                <div ref={mapContainerRef} className="w-full h-full min-h-[400px] bg-slate-200 dark:bg-gray-600"></div>
                <div className={`absolute top-4 left-1/2 -translate-x-1/2 z-[1000] px-4 py-2 rounded-full text-white font-bold shadow-lg ${statusInfo.color}`}>
                    {statusInfo.icon} {statusInfo.text}
                </div>
             </div>
             <div className="shrink-0 p-4 bg-white dark:bg-gray-800 border-t border-slate-200 dark:border-gray-700">
                <h3 className="text-lg font-bold mb-3">{t('driverInfo')}</h3>
                <div className="flex items-center gap-4">
                     <div className="p-3 rounded-full bg-slate-200 dark:bg-gray-700">
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8 text-slate-600 dark:text-slate-300" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-6-3a2 2 0 11-4 0 2 2 0 014 0zm-2 4a5 5 0 00-4.546 2.916A5.986 5.986 0 0010 16a5.986 5.986 0 004.546-2.084A5 5 0 0010 11z" clipRule="evenodd" /></svg>
                    </div>
                    <div className="flex-1 grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-2">
                        <div>
                            <p className="text-xs text-slate-500">{t('driverName')}</p>
                            <p className="font-bold">{t('mockDriverName')}</p>
                        </div>
                        <div>
                            <p className="text-xs text-slate-500">{t('vehicle')}</p>
                            <p className="font-bold">{t('mockVehicle')}</p>
                        </div>
                        <div>
                            <p className="text-xs text-slate-500">{t('licensePlate')}</p>
                            <p className="font-bold">{t('mockLicensePlate')}</p>
                        </div>
                    </div>
                </div>
             </div>
        </main>
    )
};

export default ClientActiveTripView;