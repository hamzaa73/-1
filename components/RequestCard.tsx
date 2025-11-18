import React, { useState, useEffect, FC } from 'react';
import { useLocalization } from '../App';
import { ICONS, allServices } from '../constants';
import { Booking } from '../types';
import { apiService } from '../services/index';

interface RequestCardProps {
  booking: Booking;
  onAccept: (id: string) => void;
  onDecline: (id: string) => void;
  index: number;
}

const RequestCard: FC<RequestCardProps> = ({ booking, onAccept, onDecline, index }) => {
    const { t, translateOrShowOriginal, language } = useLocalization();
    const serviceInfo = allServices[booking.service] || allServices.otherService;
    const ServiceIcon = serviceInfo ? ICONS[serviceInfo.icon] : () => null;
    
    const [pickupAddress, setPickupAddress] = useState<string | null>(null);
    const [dropAddress, setDropAddress] = useState<string | null>(null);
    const [isLoadingAddresses, setIsLoadingAddresses] = useState(true);

    useEffect(() => {
        // Stagger API calls to avoid rate-limiting
        const timer = setTimeout(() => {
            const fetchAddresses = async () => {
                setIsLoadingAddresses(true);
                try {
                    let pAddress = t('notSpecified');
                    let dAddress = t('notSpecified');

                    if (booking.pickup) {
                        const fetchedP = await apiService.reverseGeocode(booking.pickup, language);
                        pAddress = fetchedP?.split(',').slice(0, 2).join(',') || `Lat: ${booking.pickup[0].toFixed(2)}`;
                    }
                     setPickupAddress(pAddress);

                    if (booking.drop) {
                        const fetchedD = await apiService.reverseGeocode(booking.drop, language);
                        dAddress = fetchedD?.split(',').slice(0, 2).join(',') || `Lat: ${booking.drop[0].toFixed(2)}`;
                    }
                    setDropAddress(dAddress);

                } catch (error) {
                    console.error("Error reverse geocoding:", error);
                    setPickupAddress(t('routeFetchError'));
                    setDropAddress(t('routeFetchError'));
                } finally {
                    setIsLoadingAddresses(false);
                }
            };
            fetchAddresses();
        }, index * 500); // Stagger requests slightly

        return () => clearTimeout(timer);
    }, [booking.pickup, booking.drop, language, t, index]);

    return (
        <div className="bg-white dark:bg-gray-800 p-4 rounded-2xl shadow-md flex flex-col gap-4 animate-[fade-in-splash-text_0.5s_ease-out_1]">
            <div className="flex items-center gap-4 pb-3 border-b border-slate-100 dark:border-gray-700">
                <div className={`p-3 rounded-full bg-${serviceInfo?.color}/10`}>
                    <ServiceIcon className={`w-8 h-8 text-${serviceInfo?.color}`} />
                </div>
                <div className="flex-1">
                    <p className="font-bold text-lg">{translateOrShowOriginal(booking.service)}</p>
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                        {translateOrShowOriginal(booking.cargoType)}
                    </p>
                </div>
                 <div className="text-right">
                    <p className="font-bold text-lg">{booking.distance} {t('km')}</p>
                    <p className="text-sm text-slate-500 dark:text-slate-400">{booking.duration} {t('minutes')}</p>
                </div>
            </div>
            <div className="text-sm space-y-3">
                <div className="flex items-start gap-2">
                    <span className="font-semibold text-green-500 mt-0.5">●</span>
                    <div>
                        <span className="font-semibold text-slate-500">{t('from')}:</span>
                        <p>{isLoadingAddresses ? `${t('searching')}...` : pickupAddress}</p>
                    </div>
                </div>
                 <div className="flex items-start gap-2">
                    <span className="font-semibold text-red-500 mt-0.5">●</span>
                    <div>
                         <span className="font-semibold text-slate-500">{t('to')}:</span>
                         <p>{isLoadingAddresses ? `${t('searching')}...` : dropAddress}</p>
                    </div>
                </div>
            </div>
            <div className="flex items-center gap-3 pt-3 border-t border-slate-100 dark:border-gray-700">
                <button onClick={() => onDecline(booking.id)} className="flex-1 bg-slate-200 dark:bg-gray-600 font-bold py-3 rounded-lg hover:bg-slate-300 dark:hover:bg-gray-500 transition-colors">{t('decline')}</button>
                <button onClick={() => onAccept(booking.id)} className="flex-1 bg-green-600 text-white font-bold py-3 rounded-lg hover:bg-green-700 transition-colors">{t('accept')}</button>
            </div>
        </div>
    );
};

export default RequestCard;