import { Download } from 'lucide-react';
export default function OfflineMapsButton() {
  return <button type="button" onClick={() => window.dispatchEvent(new Event('kip-open-offline-map'))}
    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-kipita-sm bg-kipita-navy px-3 py-2 text-sm font-semibold text-white whitespace-normal">
    <Download className="h-4 w-4 shrink-0" /> Offline maps
  </button>;
}
