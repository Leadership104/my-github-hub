import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';
import { I18nProvider } from './i18n';
import { AuthProvider, useAuth } from './auth/useAuth';
import AuthScreen from './auth/AuthScreen';
import OnboardingScreen from './auth/OnboardingScreen';
import ResetPasswordScreen from './auth/ResetPasswordScreen';
import OAuthConsentScreen from './auth/OAuthConsentScreen';
import kipitaSplash from './assets/kipita-splash.jpeg';

import { getInterface } from './lib/interfacePref';

const CONSENT_PATH = '/.lovable/oauth/consent';

function AuthGate() {
  const { session, profile, loading } = useAuth();
  const [guest, setGuest] = React.useState(() => typeof window !== 'undefined' && localStorage.getItem('kip_guest') === '1');

  React.useEffect(() => {
    const onChange = () => setGuest(localStorage.getItem('kip_guest') === '1');
    window.addEventListener('kip-guest-changed', onChange);
    window.addEventListener('storage', onChange);
    return () => {
      window.removeEventListener('kip-guest-changed', onChange);
      window.removeEventListener('storage', onChange);
    };
  }, []);

  React.useEffect(() => {
    if (session && guest) {
      localStorage.removeItem('kip_guest');
      setGuest(false);
    }
  }, [session, guest]);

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

  if (!session && !guest && getInterface() !== 'wander') return <AuthScreen />;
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
