/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { LandingPage } from './components/LandingPage';
import { ClaimChecker } from './components/ClaimChecker';

type ViewMode = 'landing' | 'checker';

function getInitialView(): ViewMode {
  if (typeof window !== 'undefined' && window.location.pathname === '/check') {
    return 'checker';
  }
  return 'landing';
}

export default function App() {
  const [view, setView] = useState<ViewMode>(getInitialView);
  const [prefillClaim, setPrefillClaim] = useState<string>('');

  useEffect(() => {
    const handlePopState = () => {
      setView(window.location.pathname === '/check' ? 'checker' : 'landing');
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const openChecker = (prefillText?: string) => {
    setPrefillClaim(prefillText || '');
    setView('checker');
    if (window.location.pathname !== '/check') {
      window.history.pushState({ view: 'checker' }, '', '/check');
    }
    window.scrollTo(0, 0);
  };

  const backHome = () => {
    setView('landing');
    if (window.location.pathname !== '/') {
      window.history.pushState({ view: 'landing' }, '', '/');
    }
    window.scrollTo(0, 0);
  };

  if (view === 'checker') {
    return <ClaimChecker initialText={prefillClaim} onBackHome={backHome} />;
  }

  return <LandingPage onOpenChecker={openChecker} />;
}
