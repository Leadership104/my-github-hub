import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import OfflineMapsScreen from './screens/OfflineMapsScreen';
import { getRegions, readOfflineMapOrigin, clearOfflineMapUrl, OFFLINE_MAP_PARAM } from './lib/offlineMap';
import { registerOfflineApp } from './lib/offlineApp';
void registerOfflineApp().catch(() => {});
import './index.css';
import { I18nProvider } from './i18n';
import { AuthProvider, useAuth } from './auth/useAuth';
import AuthScreen from './auth/AuthScreen';
import OnboardingScreen from './auth/OnboardingScreen';
import ResetPasswordScreen from './auth/ResetPasswordScreen';
import OAuthConsentScreen from './auth/OAuthConsentScreen';
import kipitaSplash from './assets/kipita-splash.jpeg';

const CONSENT_PATH = '/.lovable/oauth/consent';

function AuthGate() {
  // Decided once at startup: Offline maps opened later from inside the app stays inside the app, keeping its location and any download.
  const [offlineStartup, setOfflineStartup] = React.useState(() =>
    new URLSearchParams(window.location.search).has(OFFLINE_MAP_PARAM) || (!navigator.onLine && window.location.pathname === '/' && getRegions().length > 0));
  const [offlineOrigin] = React.useState(readOfflineMapOrigin);
  const { session, profile, loading } = useAuth();
  // The app opens straight away for everyone; the sign-in screen only shows when requested from the profile menu.
  const [showAuth, setShowAuth] = React.useState(false);

  React.useEffect(() => {
    const open = () => setShowAuth(true);
    const close = () => setShowAuth(false);
    window.addEventListener('kip-show-auth', open);
    window.addEventListener('kip-guest-changed', close);
    return () => {
      window.removeEventListener('kip-show-auth', open);
      window.removeEventListener('kip-guest-changed', close);
    };
  }, []);

  React.useEffect(() => { if (session) setShowAuth(false); }, [session]);

  if (offlineStartup) return <OfflineMapsScreen {...(offlineOrigin || {})} onBack={() => { clearOfflineMapUrl(); setOfflineStartup(false); }} />;

  if (typeof window !== 'undefined' && window.location.pathname === '/reset-password') {
    return <ResetPasswordScreen />;
  }

  const onConsentPath = typeof window !== 'undefined' && window.location.pathname === CONSENT_PATH;

  if (loading) {
    return (
      <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-white">
        <img src={kipitaSplash} alt="Kipita" className="max-w-[60%] max-h-[60%] object-contain" />
      </div>
    );
  }

  // MCP / OAuth consent: requires a real session (guest mode is not enough).
  if (onConsentPath) return session ? <OAuthConsentScreen /> : <AuthScreen />;

  if (!session && showAuth) return <AuthScreen />;
  if (session && !profile?.onboarded) return <OnboardingScreen />;
  return <App />;
}

function Root() {
  // Clear any prior gate flag so returning users aren't affected
  if (typeof window !== 'undefined') sessionStorage.removeItem('kip_unlocked');
  return (
    <I18nProvider>
      <AuthProvider>
        <AuthGate />
      </AuthProvider>
    </I18nProvider>
  );
}

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('App root is missing');
ReactDOM.createRoot(rootElement).render(
  <React.StrictMode>
    <Root />
  </React.StrictMode>
);
