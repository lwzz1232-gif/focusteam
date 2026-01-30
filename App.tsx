import React, { useEffect, useState } from 'react';
import { Layout } from './components/Layout';
import { Splash } from './screens/Splash';
import { Login } from './screens/Login';
import { Landing } from './screens/Landing';
import { Dashboard } from './screens/Dashboard';
import { Matching } from './screens/Matching';
import { Negotiation } from './screens/Negotiation';
import { LiveSession } from './screens/LiveSession';
import { Admin } from './screens/Admin';
import { useAuth } from './hooks/useAuth';
import { Screen, SessionConfig, Partner, SessionType, SessionDuration, SessionMode } from './types';
import { SessionProvider, useSession } from './context/SessionContext';
import { db } from './utils/firebaseConfig';
import { collection, query, where, getDocs, onSnapshot, doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { getAuth, signOut } from 'firebase/auth'; 
import { AlertTriangle, RefreshCw } from 'lucide-react';

export const App: React.FC = () => {
  const [currentScreen, setCurrentScreen] = useState<Screen>(Screen.SPLASH);

  return (
    <SessionProvider setCurrentScreen={setCurrentScreen}>
      <AppContent currentScreen={currentScreen} setCurrentScreen={setCurrentScreen} />
    </SessionProvider>
  );
};

interface AppContentProps {
  currentScreen: Screen;
  setCurrentScreen: (s: Screen) => void;
}

const AppContent: React.FC<AppContentProps> = ({ currentScreen, setCurrentScreen }) => {
  // SAFETY CHECK - if auth hook fails
  let authHook = null;
  try {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    authHook = useAuth();
  } catch (e) {
    console.error("Auth hook failed:", e);
    return (
      <div className="w-screen h-screen bg-slate-950 flex flex-col items-center justify-center p-4">
        <div className="max-w-md w-full bg-red-500/10 border border-red-500/50 rounded-xl p-6 text-center">
          <div className="w-16 h-16 bg-red-500/20 rounded-full flex items-center justify-center mx-auto mb-4">
            <AlertTriangle size={32} className="text-red-500" />
          </div>
          <h3 className="text-xl font-bold text-white mb-2">Critical Error</h3>
          <p className="text-slate-300 mb-4">Authentication system failed to load</p>
          <button 
            onClick={() => window.location.reload()}
            className="w-full bg-white text-black font-bold py-3 rounded-lg hover:bg-slate-200 transition-colors flex items-center justify-center gap-2"
          >
            <RefreshCw size={18} /> Reload App
          </button>
        </div>
      </div>
    );
  }

  const { user, loading } = authHook;
  const {
    sessionConfig,
    partner,
    sessionId,
    setPartner,
    setSessionId,
    handleStartMatch,
    handleMatched,
    handleNegotiationComplete,
    handleCancelMatch,
    handleEndSession
  } = useSession();

  // --- NEW: HANDLE LOGOUT FUNCTION ---
  const handleLogout = async () => {
    try {
      const auth = getAuth();
      await signOut(auth);
      setPartner(null); // Clear session state
      setSessionId(null);
      setCurrentScreen(Screen.LOGIN);
    } catch (error) {
      console.error("Error signing out:", error);
    }
  };

  // --- NEW: INSTANT BAN CHECK ---
  // Listens to the user's document in real-time. If they get banned, kicks them out.
  useEffect(() => {
    if (!user?.id) return;

    const unsub = onSnapshot(doc(db, 'users', user.id), (docSnap) => {
        if (docSnap.exists()) {
            const data = docSnap.data();
            // Check if banned
            if (data.bannedUntil && data.bannedUntil > Date.now()) {
                const reason = data.banReason || "Violation of Terms";
                alert(`You have been banned.\nReason: ${reason}`);
                handleLogout(); // Force logout immediately
            }
        }
    });

    return () => unsub(); // Cleanup listener
  }, [user?.id]); // Re-run if user changes

  useEffect(() => {
    return () => {
      // Clean up any subscriptions
    };
  }, []);

 useEffect(() => {
  if (!loading) {
    if (user) {
      if (currentScreen === Screen.LOGIN || currentScreen === Screen.LANDING) {
        setCurrentScreen(Screen.DASHBOARD);
      }
    } else {
      if (currentScreen !== Screen.SPLASH && currentScreen !== Screen.LOGIN && currentScreen !== Screen.LANDING) {
        setCurrentScreen(Screen.LOGIN);
      }
    }
  }
}, [user, loading, currentScreen]);

const handleSplashComplete = () => {
  if (user) {
    setCurrentScreen(Screen.DASHBOARD);
  } else {
    setCurrentScreen(Screen.LANDING);
  }
};

  // 1. CHECK FOR LANDING PAGE (Render without Layout)
  if (currentScreen === Screen.LANDING) {
    return (
      <Landing 
        onGetStarted={() => setCurrentScreen(Screen.LOGIN)}
        onSignIn={() => setCurrentScreen(Screen.LOGIN)}
      />
    );
  }

  // 2. RENDER EVERYTHING ELSE (Inside Layout)
  return (
    <Layout
      user={user} 
      currentScreen={currentScreen}
      onLogout={handleLogout} 
      onAdminClick={() => setCurrentScreen(Screen.ADMIN)}
    >
      {currentScreen === Screen.SPLASH && <Splash onComplete={handleSplashComplete} />}

      {currentScreen === Screen.LOGIN && (
  <Login 
    onLogin={() => {}} 
    onBack={() => setCurrentScreen(Screen.LANDING)} 
  />
)}

      {currentScreen === Screen.DASHBOARD && user && (
        <Dashboard 
          user={user} 
          onLogout={handleLogout} 
        />
      )}
      
      {currentScreen === Screen.MATCHING && user && (
        <Matching 
          user={user}
          config={sessionConfig} 
        />
      )}

      {currentScreen === Screen.NEGOTIATION && partner && user && (
        <Negotiation
          config={sessionConfig}
          partner={partner}
          sessionId={sessionId!} 
          userId={user.id}       
        />
      )}

      {currentScreen === Screen.SESSION && user && partner && sessionId && (
        <LiveSession 
          user={user}
          partner={partner}
          config={sessionConfig}
          sessionId={sessionId}
        />
      )}

      {currentScreen === Screen.ADMIN && <Admin onBack={() => setCurrentScreen(Screen.DASHBOARD)} />}
    </Layout>
  );
};

export default App;
