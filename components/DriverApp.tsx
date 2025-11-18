import React, { useState, useEffect, FC, useMemo, useCallback, useRef } from 'react';
import { useLocalization } from '../App';
import { ICONS, allServices } from '../constants';
import { Booking, LatLngTuple } from '../types';
import { storageService, driverBackgroundService } from '../services/index';
import ActiveTripView from './ActiveTripView';
import RequestCard from './RequestCard';


declare const L: any; // Using Leaflet from CDN

const DRIVER_HISTORY_KEY = 'driver_trip_history';

// --- DRIVER APP COMPONENTS ---

const DriverHeader: FC<{ isOnline: boolean; onToggleOnline: (isOnline: boolean) => void; hasActiveTrip: boolean; }> = ({ isOnline, onToggleOnline, hasActiveTrip }) => {
    const { t } = useLocalization();
    return (
        <header className="p-4 flex justify-between items-center absolute top-0 left-0 right-0 z-[1000] pointer-events-none">
            <h1 className="text-xl font-bold text-green-600 dark:text-green-400 bg-white/80 dark:bg-gray-900/80 backdrop-blur-sm px-3 py-1 rounded-lg shadow-md">{t('driverDashboard')}</h1>
             {!hasActiveTrip && (
                 <div className="flex items-center gap-2 bg-white/80 dark:bg-gray-900/80 backdrop-blur-sm px-3 py-1 rounded-full shadow-md pointer-events-auto">
                    <span className={`text-sm font-semibold ${isOnline ? 'text-green-600' : 'text-slate-500'}`}>
                        {isOnline ? 'Online' : 'Offline'}
                    </span>
                    <button
                        onClick={() => onToggleOnline(!isOnline)}
                        className={`relative inline-flex items-center h-6 rounded-full w-11 transition-colors ${isOnline ? 'bg-green-600' : 'bg-slate-300 dark:bg-gray-600'}`}
                        role="switch"
                        aria-checked={isOnline}
                    >
                        <span className={`inline-block w-4 h-4 transform bg-white rounded-full transition-transform ${isOnline ? 'translate-x-6 rtl:-translate-x-6' : 'translate-x-1 rtl:-translate-x-1'}`} />
                    </button>
                 </div>
             )}
        </header>
    );
};


const TripHistoryCard: FC<{ booking: Booking }> = ({ booking }) => {
    const { t, translateOrShowOriginal } = useLocalization();
    const serviceInfo = allServices[booking.service] || allServices.otherService;
    const ServiceIcon = serviceInfo ? ICONS[serviceInfo.icon] : () => null;

    return (
        <div className="bg-white dark:bg-gray-800 p-4 rounded-2xl shadow-sm flex items-center gap-4">
            <div className={`p-3 rounded-full bg-${serviceInfo?.color}/10`}>
                <ServiceIcon className={`w-8 h-8 text-${serviceInfo?.color}`} />
            </div>
            <div className="flex-1">
                <p className="font-bold">{translateOrShowOriginal(booking.service)}</p>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                    {new Date(booking.time).toLocaleString()}
                </p>
            </div>
            <div className="text-right">
                <p className="font-bold">{booking.distance} {t('km')}</p>
                <p className="text-sm text-slate-500 dark:text-slate-400">{booking.duration} {t('minutes')}</p>
            </div>
        </div>
    );
};

const DriverDashboard: FC<{ 
    isOnline: boolean;
    pendingRequests: Booking[]; 
    tripHistory: Booking[];
    onAccept: (id: string) => void;
    onDecline: (id: string) => void;
    driverPosition: LatLngTuple | null;
}> = ({ isOnline, pendingRequests, tripHistory, onAccept, onDecline, driverPosition }) => {
    const { t } = useLocalization();
    const [view, setView] = useState<'requests' | 'history'>('requests');
    const mapContainerRef = useRef<HTMLDivElement>(null);
    const mapRef = useRef<any>(null);
    const driverMarkerRef = useRef<any>(null);

     const driverIcon = useMemo(() => L.divIcon({
        html: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" class="w-10 h-10 text-blue-600 drop-shadow-lg"><path d="M20 8h-3V4H3c-1.1 0-2 .9-2 2v11h2c0 1.66 1.34 3 3 3s3-1.34 3-3h6c0 1.66 1.34 3 3 3s3-1.34 3-3h2v-5l-3-4zM6 18.5c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5S6.83 18.5 6 18.5zm12 0c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5S18.83 18.5 18 18.5zM17 12H3V6h10v4h4l3 4z"/></svg>`,
        className: 'custom-leaflet-icon', iconSize: [40, 40], iconAnchor: [20, 40],
    }), []);

    useEffect(() => {
        if (mapContainerRef.current && !mapRef.current) {
            mapRef.current = L.map(mapContainerRef.current, { zoomControl: false, attributionControl: false }).setView(driverPosition || [15.3694, 44.1910], 13);
            L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png').addTo(mapRef.current);
        }
    }, [driverPosition]);

    useEffect(() => {
        const map = mapRef.current;
        if (!map) return;

        if (driverPosition) {
            if (!driverMarkerRef.current) {
                driverMarkerRef.current = L.marker(driverPosition, { icon: driverIcon }).addTo(map);
            } else {
                driverMarkerRef.current.setLatLng(driverPosition);
            }
            map.panTo(driverPosition, { animate: true, duration: 1.0 });
        } else {
            if(driverMarkerRef.current) {
                driverMarkerRef.current.remove();
                driverMarkerRef.current = null;
            }
        }

    }, [driverPosition, driverIcon]);


    return (
       <div className="flex-1 flex flex-col">
            <div ref={mapContainerRef} className="flex-1 w-full bg-slate-200 dark:bg-gray-600"></div>
            <div className="shrink-0 p-4 bg-slate-100 dark:bg-gray-900 rounded-t-2xl shadow-[0_-4px_12px_rgba(0,0,0,0.1)] z-10 max-h-[50vh] flex flex-col">
                 <div className="flex mb-4 border-b border-slate-200 dark:border-gray-700 shrink-0">
                    <button onClick={() => setView('requests')} className={`flex-1 py-2 font-semibold ${view === 'requests' ? 'text-green-600 border-b-2 border-green-600' : 'text-slate-500'}`}>
                        {t('newRequests')}
                    </button>
                    <button onClick={() => setView('history')} className={`flex-1 py-2 font-semibold ${view === 'history' ? 'text-green-600 border-b-2 border-green-600' : 'text-slate-500'}`}>
                        My Trips
                    </button>
                </div>
                <div className="flex-1 overflow-y-auto">
                    {view === 'requests' && (
                        isOnline ? (
                            pendingRequests.length > 0 ? (
                                <div className="space-y-4">
                                    {pendingRequests.map((req, index) => (
                                        <RequestCard key={req.id} booking={req} onAccept={onAccept} onDecline={onDecline} index={index}/>
                                    ))}
                                </div>
                            ) : (
                                <div className="text-center py-10 px-4">
                                    <p className="text-slate-500 dark:text-slate-400">{t('noNewRequests')}</p>
                                </div>
                            )
                        ) : (
                            <div className="text-center py-10 px-4">
                                <p className="text-lg font-semibold">You are Offline</p>
                                <p className="text-slate-500 dark:text-slate-400 mt-2">Go online to start receiving new trip requests.</p>
                            </div>
                        )
                    )}

                    {view === 'history' && (
                        tripHistory.length > 0 ? (
                            <div className="space-y-4">
                                {tripHistory.map(trip => <TripHistoryCard key={trip.id} booking={trip} />)}
                            </div>
                        ) : (
                            <div className="text-center py-10 px-4">
                                <p className="text-slate-500 dark:text-slate-400">No completed trips yet.</p>
                            </div>
                        )
                    )}
                </div>
            </div>
       </div>
    );
};

const DriverApp: FC = () => {
    const { language } = useLocalization();
    const [allBookings, setAllBookings] = useState<Booking[]>([]);
    const [tripHistory, setTripHistory] = useState<Booking[]>([]);
    const [isOnline, setIsOnline] = useState(driverBackgroundService.isOnline);
    const [driverPosition, setDriverPosition] = useState<LatLngTuple | null>(null);

    const activeTrip = useMemo(() => {
        return allBookings.find(b => ['accepted', 'arrived', 'in_progress'].includes(b.status)) || null;
    }, [allBookings]);

    const pendingRequests = useMemo(() => {
        return allBookings.filter(b => b.status === 'pending');
    }, [allBookings]);

    const refreshState = useCallback(() => {
        const bookings = storageService.loadBookings();
        setAllBookings(bookings);
        const history = localStorage.getItem(DRIVER_HISTORY_KEY);
        setTripHistory(history ? JSON.parse(history) : []);
        // Also sync the online toggle's state
        setIsOnline(driverBackgroundService.isOnline);
    }, []);
    
    // Effect to initialize state and listen for storage changes
    useEffect(() => {
      refreshState();
      // This allows for near-instant updates if another tab changes the data
      window.addEventListener('storage', refreshState);
      return () => window.removeEventListener('storage', refreshState);
    }, [refreshState]);

    // Effect to listen for location updates from the background service
    useEffect(() => {
        const updatePositionFromStorage = () => {
            const data = localStorage.getItem("driver_location");
            if (data) {
                try {
                    const parsed = JSON.parse(data);
                    // Update the online state reactively from the broadcast
                    setIsOnline(parsed.driver_is_online ?? false);
                    if (parsed.driver_is_online && parsed.driver_lat && parsed.driver_lng) {
                        setDriverPosition([parsed.driver_lat, parsed.driver_lng]);
                    } else {
                        setDriverPosition(null);
                    }
                } catch (e) {
                    setDriverPosition(null);
                }
            }
        };

        const interval = setInterval(updatePositionFromStorage, 1000); // Poll for position
        return () => clearInterval(interval);
    }, []);


    // Poll for new requests only when online and not in a trip
    useEffect(() => {
        let interval: number | null = null;
        if (isOnline && !activeTrip) {
            interval = window.setInterval(refreshState, 5000); 
        }
        return () => {
            if(interval) clearInterval(interval);
        };
    }, [isOnline, activeTrip, refreshState]);

    const handleToggleOnline = (online: boolean) => {
        // The UI state will update reactively via the localStorage listener
        if (online) {
            driverBackgroundService.goOnline();
        } else {
            driverBackgroundService.goOffline();
        }
    };

    const updateBookingStatus = (id: string, status: Booking['status']) => {
        let completedTrip: Booking | null = null;
        const bookings = storageService.loadBookings();
        const updatedBookings = bookings.map(b => {
            if (b.id === id) {
                const updatedBooking = { ...b, status, driverId: 'mockDriver01' };
                if (status === 'completed') {
                    completedTrip = updatedBooking;
                }
                return updatedBooking;
            }
            return b;
        });
        
        if (completedTrip) {
            const currentHistory = tripHistory;
            const newHistory = [completedTrip, ...currentHistory];
            setTripHistory(newHistory);
            localStorage.setItem(DRIVER_HISTORY_KEY, JSON.stringify(newHistory));
            // Remove the completed trip from the main bookings list
            const remainingBookings = updatedBookings.filter(b => b.id !== id);
            storageService.saveBookings(remainingBookings);
            driverBackgroundService.setActiveTripStatus(null);
        } else {
            storageService.saveBookings(updatedBookings);
            driverBackgroundService.setActiveTripStatus(status);
        }
        
        refreshState();
    };

    const handleAccept = (id: string) => {
        if (activeTrip) return;
        updateBookingStatus(id, 'accepted');
    };
    
    const handleDecline = (id: string) => {
        const bookings = storageService.loadBookings();
        const updatedBookings = bookings.filter(b => b.id !== id);
        storageService.saveBookings(updatedBookings);
        refreshState();
    };
    
    const handleTripUpdate = (newStatus: Booking['status']) => {
        if (activeTrip) {
            updateBookingStatus(activeTrip.id, newStatus);
        }
    };
    
    return (
        <div className={`font-sans bg-slate-100 dark:bg-gray-900 text-slate-800 dark:text-slate-200 min-h-screen transition-colors duration-300 ${language === 'ar' ? 'rtl' : 'ltr'}`}>
            <div className="max-w-4xl mx-auto flex flex-col min-h-screen relative">
                <DriverHeader isOnline={isOnline} onToggleOnline={handleToggleOnline} hasActiveTrip={!!activeTrip} />
                {activeTrip ? (
                    <ActiveTripView 
                        key={activeTrip.id}
                        trip={activeTrip}
                        onTripUpdate={handleTripUpdate}
                    />
                ) : (
                    <DriverDashboard
                        isOnline={isOnline}
                        pendingRequests={pendingRequests}
                        tripHistory={tripHistory}
                        onAccept={handleAccept}
                        onDecline={handleDecline}
                        driverPosition={driverPosition}
                    />
                )}
            </div>
        </div>
    );
};

export default DriverApp;