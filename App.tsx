// FIX: Corrected the import statement. The syntax `import React, aistudio from 'react'` is invalid.
import React from 'react';
import { AppSettings, Booking, Language, Direction, LatLngTuple } from './types';
import { storageService, authService } from './services/index';
import { translations, ICONS, allServices } from './constants';
import BookingModal from './components/BookingModal';
import DriverApp from './components/DriverApp';
import ClientActiveTripView from './components/ClientActiveTripView';
import RatingModal from './components/RatingModal';


declare const L: any; // Using Leaflet from CDN

// Helper to validate coordinates
const isValidLatLngTuple = (coord: any): coord is LatLngTuple => {
    return Array.isArray(coord) && coord.length === 2 && typeof coord[0] === 'number' && typeof coord[1] === 'number';
};

// --- Splash Screen Component ---
const SplashScreen: React.FC<{ isVisible: boolean }> = ({ isVisible }) => {
    const { t } = useLocalization();
    const TruckIcon = ICONS['truck'];
    return (
        <div className={`fixed inset-0 bg-slate-100 dark:bg-gray-900 z-[9999] flex flex-col items-center justify-center overflow-hidden transition-opacity duration-500 ${isVisible ? 'opacity-100' : 'opacity-0'}`}>
            <div className="animate-[drive-across-splash_2.5s_ease-in-out_1]">
                 <TruckIcon className="w-24 h-24 text-blue-600 dark:text-blue-400" />
            </div>
            <h1 className="text-4xl font-bold mt-4 text-slate-700 dark:text-slate-200 animate-[fade-in-splash-text_2.5s_ease-out_1]">
                {t('appTitle')}
            </h1>
        </div>
    );
};

// --- 1. AUTHENTICATION CONTEXT ---
interface AuthContextType {
  isAuthenticated: boolean;
  login: () => Promise<void>;
  logout: () => void;
}
const AuthContext = React.createContext<AuthContextType | undefined>(undefined);
export const useAuth = () => {
    const context = React.useContext(AuthContext);
    if (!context) throw new Error('useAuth must be used within an AuthProvider');
    return context;
};

// --- 2. LOCALIZATION CONTEXT ---
interface LocalizationContextType {
  t: (key: string) => string;
  translateOrShowOriginal: (key: string) => string;
  language: Language;
  direction: Direction;
  setLanguage: (lang: Language) => void;
}
const LocalizationContext = React.createContext<LocalizationContextType | undefined>(undefined);
export const useLocalization = (): LocalizationContextType => {
  const context = React.useContext(LocalizationContext);
  if (!context) throw new Error('useLocalization must be used within a LocalizationProvider');
  return context;
};

// --- 3. SETTINGS CONTEXT ---
interface SettingsContextType {
  settings: AppSettings;
  updateSettings: (newSettings: Partial<AppSettings>) => void;
}
const SettingsContext = React.createContext<SettingsContextType | undefined>(undefined);
export const useSettings = () => {
    const context = React.useContext(SettingsContext);
    if (!context) throw new Error('useSettings must be used within a SettingsProvider');
    return context;
};

// --- 4. MAIN APP COMPONENT (NOW THE ROUTER) ---
const App: React.FC = () => {
    const [isAuthenticated, setIsAuthenticated] = React.useState(authService.isAuthenticated());
    const [settings, setSettings] = React.useState<AppSettings>(storageService.loadSettings());
    const [isSplashMounted, setIsSplashMounted] = React.useState(true);
    const [isSplashVisible, setIsSplashVisible] = React.useState(true);
    const [authView, setAuthView] = React.useState<'welcome' | 'login' | 'signup'>('welcome');
    const [appMode, setAppMode] = React.useState<'client' | 'driver'>('client');

    React.useEffect(() => {
        // Timers for splash screen visibility and unmounting
        const fadeTimer = setTimeout(() => setIsSplashVisible(false), 2500);
        const unmountTimer = setTimeout(() => setIsSplashMounted(false), 3000); // 500ms for fade out
        return () => {
            clearTimeout(fadeTimer);
            clearTimeout(unmountTimer);
        };
    }, []);

    React.useEffect(() => {
        if (settings) {
            document.documentElement.classList.toggle('dark', settings.isDarkMode);
            document.documentElement.lang = settings.language;
            document.documentElement.dir = settings.language === 'ar' ? 'rtl' : 'ltr';
        }
    }, [settings]);

    const handleUpdateSettings = React.useCallback((newSettings: Partial<AppSettings>) => {
        setSettings(prev => {
            const updated = { ...prev, ...newSettings };
            storageService.saveSettings(updated);
            return updated;
        });
    }, []);

    const t = React.useCallback((key: string): string => {
        if (!settings || !key) return key;
        return translations[settings.language][key as keyof typeof translations.en] || key;
    }, [settings]);

    const translateOrShowOriginal = React.useCallback((key: string): string => {
        if (!settings || !key) return key;
        const translated = translations[settings.language][key as keyof typeof translations.en];
        return translated || key;
    }, [settings]);

    const localizationContextValue = React.useMemo(() => ({
        t,
        translateOrShowOriginal,
        language: settings?.language || 'ar',
        direction: (settings?.language === 'ar' ? 'rtl' : 'ltr') as Direction,
        setLanguage: (lang: Language) => handleUpdateSettings({ language: lang }),
    }), [t, translateOrShowOriginal, settings?.language, handleUpdateSettings]);
    
    const authContextValue = React.useMemo(() => ({
        isAuthenticated,
        login: async () => {
            await authService.login();
            setIsAuthenticated(true);
        },
        logout: () => {
            authService.logout();
            setIsAuthenticated(false);
            setAuthView('welcome'); // Reset to welcome screen on logout
        }
    }), [isAuthenticated]);

    const settingsContextValue = React.useMemo(() => ({
        settings: settings!,
        updateSettings: handleUpdateSettings
    }), [settings, handleUpdateSettings]);
    
    const renderAuthScreens = () => {
        switch (authView) {
            case 'login': return <LoginScreen onSignupClick={() => setAuthView('signup')} onBack={() => setAuthView('welcome')} />;
            case 'signup': return <SignupScreen onLoginClick={() => setAuthView('login')} onBack={() => setAuthView('welcome')} />;
            case 'welcome':
            default: return <WelcomeScreen onLoginClick={() => setAuthView('login')} onSignupClick={() => setAuthView('signup')} />;
        }
    };

    const renderMainApp = () => {
        return (
            <>
                {appMode === 'client' ? <ClientApp /> : <DriverApp />}
                {/* DEV-ONLY TOGGLE */}
                <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[100] bg-black/70 text-white text-xs px-4 py-2 rounded-full shadow-lg">
                    <button onClick={() => setAppMode(appMode === 'client' ? 'driver' : 'client')}>
                        {t(appMode === 'client' ? 'switchToDriver' : 'switchToClient')}
                    </button>
                </div>
            </>
        );
    };

    return (
        <AuthContext.Provider value={authContextValue}>
            <LocalizationContext.Provider value={localizationContextValue}>
                <SettingsContext.Provider value={settingsContextValue}>
                    {/* Splash screen is rendered on top, and unmounts after animation */}
                    {isSplashMounted && <SplashScreen isVisible={isSplashVisible} />}

                    <div className={`font-sans bg-slate-100 dark:bg-gray-900 text-slate-800 dark:text-slate-200 min-h-screen transition-colors duration-300`}>
                        {isAuthenticated ? renderMainApp() : renderAuthScreens()}
                    </div>
                </SettingsContext.Provider>
            </LocalizationContext.Provider>
        </AuthContext.Provider>
    );
};


// --- AUTHENTICATION SCREENS ---
const WelcomeScreen: React.FC<{ onLoginClick: () => void; onSignupClick: () => void }> = ({ onLoginClick, onSignupClick }) => {
    const { t } = useLocalization();
    const TruckIcon = ICONS['truck'];
    return (
        <div className="flex flex-col items-center justify-center min-h-screen p-4 text-center">
             <TruckIcon className="w-24 h-24 text-blue-600 dark:text-blue-400" />
            <h1 className="text-4xl font-bold mt-4">{t('welcomeTo')} <span className="text-blue-600 dark:text-blue-400">{t('appTitle')}</span></h1>
            <p className="text-slate-500 dark:text-slate-400 mt-2 mb-8">{t('bookEasily')}</p>
            <div className="w-full max-w-xs space-y-4">
                <button onClick={onLoginClick} className="w-full bg-blue-600 text-white font-bold py-3 px-8 rounded-full hover:bg-blue-700 transition-transform transform hover:scale-105 shadow-lg">{t('login')}</button>
                <button onClick={onSignupClick} className="w-full bg-slate-200 dark:bg-gray-700 text-slate-800 dark:text-slate-200 font-bold py-3 px-8 rounded-full hover:bg-slate-300 dark:hover:bg-gray-600 transition-transform transform hover:scale-105">{t('signup')}</button>
            </div>
        </div>
    );
};

const AuthForm: React.FC<React.PropsWithChildren<{ title: string; onBack: () => void }>> = ({ title, onBack, children }) => {
    const { direction } = useLocalization();
    return (
        <div className="flex flex-col items-center justify-center min-h-screen p-4">
             <div className="w-full max-w-sm">
                <button onClick={onBack} className="absolute top-4 left-4 p-2 rounded-full hover:bg-slate-200 dark:hover:bg-gray-700">
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={direction === 'rtl' ? "M9 5l7 7-7 7" : "M15 19l-7-7 7-7"} /></svg>
                </button>
                <h1 className="text-3xl font-bold text-center mb-8">{title}</h1>
                <div className="bg-white dark:bg-gray-800 p-6 rounded-2xl shadow-md">
                    {children}
                </div>
            </div>
        </div>
    );
};

const LoginScreen: React.FC<{ onSignupClick: () => void; onBack: () => void; }> = ({ onSignupClick, onBack }) => {
    const { t } = useLocalization();
    const { login } = useAuth();
    const [isLoading, setIsLoading] = React.useState(false);
    
    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsLoading(true);
        await login();
        // setIsLoading(false) is not needed as the component will unmount
    };

    return (
        <AuthForm title={t('login')} onBack={onBack}>
            <form onSubmit={handleLogin} className="space-y-4">
                <AuthInput id="email" label={t('email')} type="email" />
                <AuthInput id="password" label={t('password')} type="password" />
                <button type="submit" disabled={isLoading} className="w-full bg-blue-600 text-white font-bold py-3 rounded-lg hover:bg-blue-700 disabled:bg-slate-400">
                    {isLoading ? <Spinner /> : t('login')}
                </button>
                <p className="text-center text-sm text-slate-500 dark:text-slate-400">
                    {t('dontHaveAccount')} <button type="button" onClick={onSignupClick} className="font-semibold text-blue-600 hover:underline">{t('signup')}</button>
                </p>
            </form>
        </AuthForm>
    );
};

const SignupScreen: React.FC<{ onLoginClick: () => void; onBack: () => void; }> = ({ onLoginClick, onBack }) => {
    const { t } = useLocalization();
    const { login: signup } = useAuth(); // Using login as signup for mock
    const [isLoading, setIsLoading] = React.useState(false);

    const handleSignup = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsLoading(true);
        await signup();
    };

    return (
        <AuthForm title={t('signup')} onBack={onBack}>
            <form onSubmit={handleSignup} className="space-y-4">
                <AuthInput id="fullName" label={t('fullName')} type="text" />
                <AuthInput id="email-signup" label={t('email')} type="email" />
                <AuthInput id="password-signup" label={t('password')} type="password" />
                <AuthInput id="confirmPassword" label={t('confirmPassword')} type="password" />
                <button type="submit" disabled={isLoading} className="w-full bg-blue-600 text-white font-bold py-3 rounded-lg hover:bg-blue-700 disabled:bg-slate-400">
                     {isLoading ? <Spinner /> : t('signup')}
                </button>
                <p className="text-center text-sm text-slate-500 dark:text-slate-400">
                    {t('alreadyHaveAccount')} <button type="button" onClick={onLoginClick} className="font-semibold text-blue-600 hover:underline">{t('login')}</button>
                </p>
            </form>
        </AuthForm>
    );
};

const AuthInput: React.FC<{id: string, label: string, type: string}> = ({id, label, type}) => (
    <div>
        <label htmlFor={id} className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{label}</label>
        <input id={id} type={type} required className="w-full p-2 border border-slate-300 dark:border-gray-600 bg-white dark:bg-gray-700 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500" />
    </div>
);
const Spinner: React.FC = () => <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin mx-auto"></div>;


// --- 4. MAIN APPLICATION (The booking part) ---
const ClientApp: React.FC = () => {
  const { language } = useLocalization();
  const [bookings, setBookings] = React.useState<Booking[]>(storageService.loadBookings());
  const [isBookingModalOpen, setIsBookingModalOpen] = React.useState(false);
  const [isSettingsModalOpen, setIsSettingsModalOpen] = React.useState(false);
  const [selectedBooking, setSelectedBooking] = React.useState<Booking | null>(null);

  const [activeTrip, setActiveTrip] = React.useState<Booking | null>(null);
  const [showRatingModalFor, setShowRatingModalFor] = React.useState<Booking | null>(null);


  const refreshBookings = React.useCallback(() => {
    const allBookings = storageService.loadBookings();
    setBookings(allBookings);

    // An active trip is one that's been accepted or is in progress.
    const currentActiveTrip = allBookings.find(b => ['accepted', 'in_progress'].includes(b.status));
    setActiveTrip(currentActiveTrip || null);

    // If there's no active trip, check if there's a recently completed trip that needs a rating.
    if (!currentActiveTrip) {
        const completedUnratedTrip = allBookings.find(b => b.status === 'completed' && typeof b.rating === 'undefined');
        if (completedUnratedTrip) {
            setShowRatingModalFor(completedUnratedTrip);
        }
    }
  }, []);

  // Poll for updates to simulate real-time communication from the "driver"
  React.useEffect(() => {
    refreshBookings(); // Initial check
    const interval = setInterval(refreshBookings, 2000); // Check every 2 seconds
    return () => clearInterval(interval);
  }, [refreshBookings]);


  const handleDeleteBooking = (id: string) => {
    const updatedBookings = bookings.filter(b => b.id !== id);
    storageService.saveBookings(updatedBookings);
    refreshBookings();
  };

  const handleRatingSubmit = (bookingId: string, rating: number) => {
      const allBookings = storageService.loadBookings();
      const updatedBookings = allBookings.map(b => 
          b.id === bookingId ? { ...b, rating } : b
      );
      storageService.saveBookings(updatedBookings);
      setShowRatingModalFor(null);
      refreshBookings();
  };

  const renderContent = () => {
    // If there's an active trip (accepted or in_progress), show the tracking view.
    if (activeTrip) {
        return <ClientActiveTripView trip={activeTrip} />;
    }
    // Otherwise, show the main booking screen.
    return (
        <MainContent
            onBookNow={() => setIsBookingModalOpen(true)}
            // Only show pending or completed & rated bookings on the main screen.
            bookings={bookings.filter(b => b.status === 'pending' || (b.status === 'completed' && typeof b.rating !== 'undefined'))}
            onViewBooking={setSelectedBooking}
            onDeleteBooking={handleDeleteBooking}
        />
    );
  };

  return (
    <div className={`font-sans bg-slate-100 dark:bg-gray-900 text-slate-800 dark:text-slate-200 min-h-screen transition-colors duration-300 ${language === 'ar' ? 'rtl' : 'ltr'}`}>
        <div className="max-w-4xl mx-auto flex flex-col min-h-screen">
            <Header onSettingsClick={() => setIsSettingsModalOpen(true)} />
            {renderContent()}
        </div>

        {isBookingModalOpen && <BookingModal onClose={() => setIsBookingModalOpen(false)} onSave={refreshBookings} />}
        {isSettingsModalOpen && <SettingsModal onClose={() => setIsSettingsModalOpen(false)} />}
        {selectedBooking && <BookingReviewDialog booking={selectedBooking} onClose={() => setSelectedBooking(null)} />}
        {showRatingModalFor && <RatingModal booking={showRatingModalFor} onSubmit={handleRatingSubmit} onClose={() => setShowRatingModalFor(null)} />}
    </div>
  );
};

// --- UI COMPONENTS (for MainApp) ---

const LoadingScreen: React.FC<{ message: string }> = ({ message }) => (
  <div className="flex items-center justify-center min-h-screen bg-slate-100 dark:bg-gray-900">
    <div className="text-center">
      <div className="w-12 h-12 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto"></div>
      <p className="mt-4 text-lg font-semibold text-slate-700 dark:text-slate-300">{message}</p>
    </div>
  </div>
);

const Header: React.FC<{ onSettingsClick: () => void }> = ({ onSettingsClick }) => {
  const { t } = useLocalization();
  return (
    <header className="p-4 flex justify-between items-center sticky top-0 bg-slate-100/80 dark:bg-gray-900/80 backdrop-blur-sm z-40">
      <h1 className="text-xl font-bold text-blue-600 dark:text-blue-400">{t('appTitle')}</h1>
      <button onClick={onSettingsClick} className="p-2 rounded-full hover:bg-slate-200 dark:hover:bg-gray-700 transition-colors">
        <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0 3.35a1.724 1.724 0 001.066 2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
      </button>
    </header>
  );
};

const MainContent: React.FC<{ onBookNow: () => void; bookings: Booking[]; onViewBooking: (b: Booking) => void; onDeleteBooking: (id: string) => void; }> = ({ onBookNow, bookings, onViewBooking, onDeleteBooking }) => {
    const { t } = useLocalization();
    const latestPendingBooking = bookings.find(b => b.status === 'pending');

    return (
        <main className="flex-1 p-4">
            <div className="bg-white dark:bg-gray-800 p-6 rounded-2xl shadow-md text-center">
                {latestPendingBooking ? (
                    <>
                        <h2 className="text-2xl font-bold mb-2">{t('waitingForDriver')}</h2>
                        <div className="w-12 h-12 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto my-4"></div>
                        <p className="text-slate-500 dark:text-slate-400 mb-6">{t('service')}: {latestPendingBooking.service}</p>
                    </>
                ) : (
                    <>
                        <h2 className="text-2xl font-bold mb-1">{t('welcome')}</h2>
                        <p className="text-slate-500 dark:text-slate-400 mb-6">{t('bookEasily')}</p>
                        <button onClick={onBookNow} className="bg-blue-600 text-white font-bold py-3 px-8 rounded-full hover:bg-blue-700 transition-transform transform hover:scale-105 shadow-lg">
                            {t('bookNow')}
                        </button>
                    </>
                )}
            </div>

            {bookings.filter(b => b.status !== 'pending').length > 0 && (
                <div className="mt-8">
                    <h3 className="text-lg font-bold mb-4">{t('savedBooking')}</h3>
                    <div className="space-y-4">
                        {bookings.filter(b => b.status !== 'pending').map(booking => (
                            <BookingCard key={booking.id} booking={booking} onView={() => onViewBooking(booking)} onDelete={() => onDeleteBooking(booking.id)} />
                        ))}
                    </div>
                </div>
            )}
        </main>
    );
};

const BookingCard: React.FC<{ booking: Booking; onView: () => void; onDelete: () => void; }> = ({ booking, onView, onDelete }) => {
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
                    {translateOrShowOriginal(booking.cargoType)} • {booking.distance} {t('km')}
                </p>
            </div>
            <div className="flex items-center gap-2">
                 <button onClick={onView} className="px-4 py-2 text-sm font-semibold bg-blue-100 text-blue-700 dark:bg-blue-900/50 dark:text-blue-300 rounded-full hover:bg-blue-200 dark:hover:bg-blue-900">{t('view')}</button>
                <button onClick={onDelete} className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-100 dark:hover:bg-red-900/50 rounded-full">
                   <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z" clipRule="evenodd" /></svg>
                </button>
            </div>
        </div>
    );
};

const BookingReviewDialog: React.FC<{ booking: Booking; onClose: () => void }> = ({ booking, onClose }) => {
    const { t, translateOrShowOriginal } = useLocalization();
    const mapContainerRef = React.useRef<HTMLDivElement>(null);
    const mapRef = React.useRef<any>(null);

    React.useEffect(() => {
        if (mapContainerRef.current && !mapRef.current) {
            mapRef.current = L.map(mapContainerRef.current, { zoomControl: false, scrollWheelZoom: false, dragging: false, touchZoom: false, doubleClickZoom: false })
                .setView([15.3694, 44.1910], 7);
            L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png').addTo(mapRef.current);
        }

        const map = mapRef.current;
        if (!map) return;

        map.eachLayer((layer: any) => { if (!!layer.toGeoJSON) map.removeLayer(layer); });
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png').addTo(map);

        const pickupIcon = L.divIcon({ html: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" class="w-8 h-8 text-green-600 drop-shadow-md"><path fill-rule="evenodd" d="M12 2.25c-3.96 0-7.25 3.29-7.25 7.25 0 4.5 7.25 11.25 7.25 11.25s7.25-6.75 7.25-11.25C19.25 5.54 15.96 2.25 12 2.25zm0 9.75a2.5 2.5 0 100-5 2.5 2.5 0 000 5z" clip-rule="evenodd"></path></svg>`, className: 'custom-leaflet-icon', iconSize: [32, 32], iconAnchor: [16, 32] });
        const dropIcon = L.divIcon({ html: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" class="w-8 h-8 text-blue-600 drop-shadow-md"><path fill-rule="evenodd" d="M12 2.25c-3.96 0-7.25 3.29-7.25 7.25 0 4.5 7.25 11.25 7.25 11.25s7.25-6.75 7.25-11.25C19.25 5.54 15.96 2.25 12 2.25zm0 9.75a2.5 2.5 0 100-5 2.5 2.5 0 000 5z" clip-rule="evenodd"></path></svg>`, className: 'custom-leaflet-icon', iconSize: [32, 32], iconAnchor: [16, 32] });

        if (isValidLatLngTuple(booking.pickup)) L.marker(booking.pickup, { icon: pickupIcon }).addTo(map);
        if (isValidLatLngTuple(booking.drop)) L.marker(booking.drop, { icon: dropIcon }).addTo(map);

        if (isValidLatLngTuple(booking.pickup) && isValidLatLngTuple(booking.drop)) {
            if (booking.route) {
                L.polyline(booking.route, { color: '#2563eb', weight: 5 }).addTo(map);
            }
            const bounds = L.latLngBounds([booking.pickup, booking.drop]);
            requestAnimationFrame(() => { if (mapRef.current) { map.invalidateSize(); map.fitBounds(bounds.pad(0.2)); } });
        }
    }, [booking]);

    const ReviewItem: React.FC<{label: string, value: string | undefined}> = ({label, value}) => value ? (
        <div className="flex justify-between py-2 border-b border-slate-100 dark:border-gray-600 last:border-0"><p className="text-slate-500 dark:text-slate-400">{label}</p><p className="font-semibold">{value}</p></div>
    ) : null;

    return (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={onClose}>
            <div className="bg-slate-50 dark:bg-gray-800 rounded-2xl shadow-xl w-full max-w-md" onClick={e => e.stopPropagation()}>
                <header className="p-4 border-b border-slate-200 dark:border-gray-700"><h2 className="text-lg font-bold">{t('reviewTitle')}</h2></header>
                <div className="p-4 space-y-4 max-h-[70vh] overflow-y-auto">
                    <div ref={mapContainerRef} className="w-full h-48 rounded-lg bg-slate-200 dark:bg-gray-600 border border-slate-300 dark:border-gray-500"></div>
                    <div className="p-4 bg-white dark:bg-gray-700 rounded-lg">
                        <ReviewItem label={t('service')} value={translateOrShowOriginal(booking.service)} />
                        <ReviewItem label={t('cargoType')} value={translateOrShowOriginal(booking.cargoType)} />
                        <ReviewItem label={t('sizeCategory')} value={translateOrShowOriginal(booking.size)} />
                        <ReviewItem label={t('weightKg')} value={booking.weight} />
                        <ReviewItem label={t('preference')} value={booking.preference ? translateOrShowOriginal(booking.preference) : ''} />
                        <ReviewItem label={t('time')} value={booking.scheduledTime} />
                        <ReviewItem label={t('distance')} value={booking.distance ? `${booking.distance} ${t('km')}` : ''} />
                        <ReviewItem label={t('duration')} value={booking.duration ? `${booking.duration} ${t('minutes')}` : ''} />
                    </div>
                </div>
                <footer className="p-4 border-t border-slate-200 dark:border-gray-700"><button onClick={onClose} className="w-full bg-slate-200 dark:bg-gray-600 font-bold py-3 rounded-lg">{t('close')}</button></footer>
            </div>
        </div>
    );
};

const SettingsModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
    const { settings, updateSettings } = useSettings();
    const { t, language, setLanguage } = useLocalization();
    const { logout } = useAuth();

    return (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={onClose}>
            <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl w-full max-w-sm" onClick={e => e.stopPropagation()}>
                <header className="p-4 border-b border-slate-200 dark:border-gray-700 flex justify-between items-center">
                    <h2 className="text-lg font-bold">{t('settings')}</h2>
                    <button onClick={onClose} className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-gray-700">
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                    </button>
                </header>
                <div className="p-4 space-y-4">
                    <h3 className="text-sm font-semibold text-slate-500">{t('appearance')}</h3>
                    <SwitchRow label={t('darkMode')} checked={settings.isDarkMode} onChange={isDarkMode => updateSettings({ isDarkMode })}>🌙</SwitchRow>

                    <h3 className="text-sm font-semibold text-slate-500 pt-2">{t('notifications')}</h3>
                    <SwitchRow label={t('enableNotifications')} checked={settings.notificationsEnabled} onChange={notificationsEnabled => updateSettings({ notificationsEnabled })}>🔔</SwitchRow>
                    
                    <h3 className="text-sm font-semibold text-slate-500 pt-2">{t('location')}</h3>
                    <SwitchRow label={t('autoLocation')} checked={settings.autoLocation} onChange={autoLocation => updateSettings({ autoLocation })}>📍</SwitchRow>

                    <h3 className="text-sm font-semibold text-slate-500 pt-2">{t('language')}</h3>
                    <div className="flex items-center gap-2 p-2 bg-slate-100 dark:bg-gray-700 rounded-lg">
                        <button onClick={() => setLanguage('ar')} className={`w-full py-2 rounded-md font-semibold ${language === 'ar' ? 'bg-white dark:bg-gray-800 shadow' : ''}`}>{t('arabic')}</button>
                        <button onClick={() => setLanguage('en')} className={`w-full py-2 rounded-md font-semibold ${language === 'en' ? 'bg-white dark:bg-gray-800 shadow' : ''}`}>{t('english')}</button>
                    </div>

                    <button onClick={logout} className="w-full mt-4 py-3 bg-red-500/10 text-red-600 dark:text-red-400 font-bold rounded-lg hover:bg-red-500/20">{t('logout')}</button>
                </div>
            </div>
        </div>
    );
};

const SwitchRow: React.FC<React.PropsWithChildren<{ label: string; checked: boolean; onChange: (checked: boolean) => void }>> = ({ label, checked, onChange, children }) => {
    return (
        <div className="flex justify-between items-center p-3 bg-slate-100 dark:bg-gray-700 rounded-lg">
            <div className="flex items-center gap-3">
                <span className="text-lg">{children}</span>
                <span className="font-semibold">{label}</span>
            </div>
            <button
                onClick={() => onChange(!checked)}
                className={`relative inline-flex items-center h-6 rounded-full w-11 transition-colors ${checked ? 'bg-blue-600' : 'bg-slate-300 dark:bg-gray-600'}`}
                role="switch"
                aria-checked={checked}
            >
                <span className={`inline-block w-4 h-4 transform bg-white rounded-full transition-transform ${checked ? 'translate-x-6 rtl:-translate-x-6' : 'translate-x-1 rtl:-translate-x-1'}`} />
            </button>
        </div>
    );
};

export default App;