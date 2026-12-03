import SafetyScreen from '@/screens/SafetyScreen';
import { useSharedApp } from '@/lib/sharedApp';
import { Modal } from '../ui';
export function AdvisoryDialog({ open, onClose }: { open: boolean; onClose: () => void; city?: string; country?: string; countryCode?: string; state?: string }) {
  const { location } = useSharedApp();
  return <Modal open={open} onClose={onClose} full><div className="h-dvh pt-8"><SafetyScreen locationName={location.name} countryCode={location.countryCode} lat={location.lat} lng={location.lng} onBack={onClose} /></div></Modal>;
}
