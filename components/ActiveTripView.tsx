import React, { FC, useEffect, useRef, useState } from 'react';
import { Booking, LatLngTuple } from '../types';
import { useLocalization } from '../App';
import { apiService, driverBackgroundService } from '../services';
import { ICONS } from '../constants';

declare const L: any; // Using Leaflet from CDN

const isValidLatLngTuple = (coord: any): coord is LatLngTuple => {
    return Array.isArray(coord) && coord.length === 2 && typeof coord[0] === 'number' && typeof coord[1] === 'number';
};

interface ActiveTripViewProps {
    trip: Booking;
    onTripUpdate: (newStatus: Booking['status']) => void;
}

const CompletionSummary: FC<{ trip: Booking; onConfirm: () => void }> = ({ trip, onConfirm }) => {
    const { t } = useLocalization();
    // Dummy fare calculation
    const fare = (parseFloat(trip.distance || '0') * 0.5 + 2).toFixed(2);
    
    return (
        <div className="absolute inset-0 bg-black/60 z-[2000] flex items-center justify-center p-4">
            <div className="bg-white dark:bg-gray-800 p-6 rounded-2xl w-full max-w-sm text-center">
                <h2 className="text-2xl font-bold text-green-600">{t('tripCompleted')}!</h2>
                <p className="text-slate-500 dark:text-slate-400 mt-2 mb-6">Trip summary</p>
                <div className="space-y-3 text-left bg-slate-100 dark:bg-gray-700 p-4 rounded-lg mb-6">
                    <div className="flex justify-between"><span className="text-slate-500">{t('distance')}</span><span className="font-bold">{trip.distance} {t('km')}</span></div>
                    <div className="flex justify-between"><span className="text-slate-500">{t('duration')}</span><span className="font-bold">{trip.duration} {t('minutes')}</span></div>
                    <div className="flex justify-between text-lg"><span className="text-slate-500">Fare</span><span className="font-bold text-green-600">${fare}</span></div>
                </div>
                <button onClick={onConfirm} className="w-full bg-blue-600 text-white font-bold py-3 rounded-lg hover:bg-blue-700">
                    Back to Home
                </button>
            </div>
        </div>
    );
};

const ActiveTripView: FC<ActiveTripViewProps> = ({ trip, onTripUpdate }) => {
    const { t, language } = useLocalization();
    const mapContainerRef = useRef<HTMLDivElement>(null);
    const mapRef = useRef<any>(null);
    const driverMarkerRef = useRef<any>(null);
    const layersRef = useRef<any[]>([]);

    const [driverPosition, setDriverPosition] = useState<LatLngTuple | null>(null);
    const [currentRoute, setCurrentRoute] = useState<LatLngTuple[] | null>(null);
    const [pickupAddress, setPickupAddress] = useState<string>('');
    const [dropAddress, setDropAddress] = useState<string>('');
    const [isSummaryVisible, setIsSummaryVisible] = useState(false);

    const driverIcon = L.divIcon({
        html: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" class="w-10 h-10 text-blue-600 drop-shadow-lg"><path d="M20 8h-3V4H3c-1.1 0-2 .9-2 2v11h2c0 1.66 1.34 3 3 3s3-1.34 3-3h6c0 1.66 1.34 3 3 3s3-1.34 3-3h2v-5l-3-4zM6 18.5c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5S6.83 18.5 6 18.5zm12 0c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5S18.83 18.5 18 18.5zM17 12H3V6h10v4h4l3 4z"/></svg>`,
        className: 'custom-leaflet-icon', iconSize: [40, 40], iconAnchor: [20, 40],
    });

    // --- MAP INITIALIZATION ---
    useEffect(() => {
        if (mapContainerRef.current && !mapRef.current) {
            mapRef.current = L.map(mapContainerRef.current, { zoomControl: false }).setView([15.3694, 44.1910], 7);
            L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png').addTo(mapRef.current);
        }
        
        // When the view mounts, ensure the background service knows the trip status
        driverBackgroundService.setActiveTripStatus(trip.status);
    }, [trip.status]);

    // --- GPS TRACKING (from localStorage) ---
    useEffect(() => {
        const updatePosition = () => {
            const data = localStorage.getItem("driver_location");
            if (data) {
                try {
                    const parsed = JSON.parse(data);
                    if (parsed.driver_is_online && parsed.driver_lat && parsed.driver_lng) {
                        const newPos: LatLngTuple = [parsed.driver_lat, parsed.driver_lng];
                        setDriverPosition(newPos);
                    }
                } catch(e) { console.error("Error parsing driver location", e); }
            }
        };

        const intervalId = setInterval(updatePosition, 1000); // Poll every second for smooth updates
        return () => clearInterval(intervalId);
    }, []);

    // --- DYNAMIC ROUTE FETCHING ---
    useEffect(() => {
        const fetchRoute = async (start: LatLngTuple, end: LatLngTuple) => {
            const { info } = await apiService.fetchRoute(start, end);
            if (info?.route) setCurrentRoute(info.route);
        };

        if (trip.status === 'accepted' && driverPosition && isValidLatLngTuple(trip.pickup)) {
            fetchRoute(driverPosition, trip.pickup);
        } else if (trip.status === 'in_progress' && isValidLatLngTuple(trip.pickup) && isValidLatLngTuple(trip.drop)) {
            fetchRoute(trip.pickup, trip.drop);
        } else {
            setCurrentRoute(null); // Clear route for 'arrived' state
        }
    }, [trip.status, driverPosition, trip.pickup, trip.drop]);

    // --- ADDRESS FETCHING ---
    useEffect(() => {
        const fetchAddresses = async () => {
            if (isValidLatLngTuple(trip.pickup)) {
                const pAddress = await apiService.reverseGeocode(trip.pickup, language);
                setPickupAddress(pAddress || '');
            }
            if (isValidLatLngTuple(trip.drop)) {
                const dAddress = await apiService.reverseGeocode(trip.drop, language);
                setDropAddress(dAddress || '');
            }
        };
        fetchAddresses();
    }, [trip.pickup, trip.drop, language]);

    // --- MAP DRAWING & VIEW UPDATE ---
    useEffect(() => {
        const map = mapRef.current;
        if (!map) return;

        layersRef.current.forEach(layer => map.removeLayer(layer));
        layersRef.current = [];

        if (driverPosition) {
            if (!driverMarkerRef.current) {
                driverMarkerRef.current = L.marker(driverPosition, { icon: driverIcon, zIndexOffset: 1000 }).addTo(map);
            } else {
                 driverMarkerRef.current.setLatLng(driverPosition);
            }
             map.panTo(driverPosition, { animate: true, duration: 1.0 });
        }

        const pickupIcon = L.divIcon({ html: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" class="w-8 h-8 text-green-600 drop-shadow-md"><path fill-rule="evenodd" d="M12 2.25c-3.96 0-7.25 3.29-7.25 7.25 0 4.5 7.25 11.25 7.25 11.25s7.25-6.75 7.25-11.25C19.25 5.54 15.96 2.25 12 2.25z"/></svg>`, className: 'custom-leaflet-icon', iconSize: [32, 32], iconAnchor: [16, 32] });
        const dropIcon = L.divIcon({ html: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" class="w-8 h-8 text-red-600 drop-shadow-md"><path fill-rule="evenodd" d="M12 2.25c-3.96 0-7.25 3.29-7.25 7.25 0 4.5 7.25 11.25 7.25 11.25s7.25-6.75 7.25-11.25C19.25 5.54 15.96 2.25 12 2.25z"/></svg>`, className: 'custom-leaflet-icon', iconSize: [32, 32], iconAnchor: [16, 32] });
        
        if (currentRoute) {
            const routeLine = L.polyline(currentRoute, { color: '#2563eb', weight: 6, opacity: 0.8 }).addTo(map);
            layersRef.current.push(routeLine);
        }

        const bounds = L.latLngBounds([]);
        if (driverPosition) bounds.extend(driverPosition);

        if (trip.status === 'accepted' || trip.status === 'arrived') {
            if (isValidLatLngTuple(trip.pickup)) {
                const pMarker = L.marker(trip.pickup, { icon: pickupIcon }).addTo(map);
                layersRef.current.push(pMarker);
                bounds.extend(trip.pickup);
            }
        }
        
        if (trip.status === 'in_progress') {
             if (isValidLatLngTuple(trip.pickup)) {
                const pMarker = L.marker(trip.pickup, { icon: pickupIcon }).addTo(map);
                layersRef.current.push(pMarker);
                bounds.extend(trip.pickup);
            }
            if (isValidLatLngTuple(trip.drop)) {
                const dMarker = L.marker(trip.drop, { icon: dropIcon }).addTo(map);
                layersRef.current.push(dMarker);
                bounds.extend(trip.drop);
            }
        }
        
        if(bounds.isValid()) {
            map.fitBounds(bounds.pad(0.3), { animate: true, duration: 1.0 });
        }

    }, [driverPosition, currentRoute, trip.status, trip.pickup, trip.drop, driverIcon]);
    
    const handleTripStatusChange = (newStatus: Booking['status']) => {
        driverBackgroundService.setActiveTripStatus(newStatus); // Inform the background service immediately
        onTripUpdate(newStatus);
    };

    const getStatusInfo = () => {
        switch (trip.status) {
            case 'accepted': return { title: 'On the way to Client', address: pickupAddress };
            case 'arrived': return { title: 'Arrived at Pickup Location', address: pickupAddress };
            case 'in_progress': return { title: 'Trip in Progress', address: dropAddress };
            default: return { title: 'Current Trip', address: '' };
        }
    };
    const statusInfo = getStatusInfo();

    const renderActionButtons = () => {
        switch (trip.status) {
            case 'accepted':
                return <button onClick={() => handleTripStatusChange('arrived')} className="w-full bg-blue-600 text-white font-bold py-3.5 rounded-lg text-lg">Arrived at Client Location</button>;
            case 'arrived':
                return <button onClick={() => handleTripStatusChange('in_progress')} className="w-full bg-green-600 text-white font-bold py-3.5 rounded-lg text-lg">{t('startTrip')}</button>;
            case 'in_progress':
                return <button onClick={() => setIsSummaryVisible(true)} className="w-full bg-red-600 text-white font-bold py-3.5 rounded-lg text-lg">{t('endTrip')}</button>;
            default: return null;
        }
    };

    return (
        <main className="flex-1 flex flex-col bg-slate-200 dark:bg-gray-900">
            <div className="relative flex-1">
                <div ref={mapContainerRef} className="w-full h-full bg-slate-200 dark:bg-gray-600 overflow-hidden"></div>
                {isSummaryVisible && <CompletionSummary trip={trip} onConfirm={() => onTripUpdate('completed')} />}
            </div>
            <div className="shrink-0 p-4 bg-white dark:bg-gray-800 rounded-t-2xl shadow-[0_-4px_12px_rgba(0,0,0,0.1)] z-10">
                <div className="text-center mb-4">
                    <h2 className="text-xl font-bold text-slate-800 dark:text-slate-100">{statusInfo.title}</h2>
                    <p className="text-slate-500 dark:text-slate-400 truncate">{statusInfo.address}</p>
                </div>
                
                <div className="mb-4">
                    {renderActionButtons()}
                </div>

                <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
                   <ICONS.directions_car className="w-5 h-5" />
                   <span>{trip.distance} {t('km')}</span>
                   <span className="text-slate-300 dark:text-gray-600">|</span>
                   <ICONS.history className="w-5 h-5" />
                   <span>{trip.duration} {t('minutes')}</span>
                </div>
            </div>
        </main>
    );
};

export default ActiveTripView;