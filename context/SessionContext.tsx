import React, { createContext, useContext, useState } from 'react';
import { SessionConfig, Partner, SessionType, SessionDuration, SessionMode, Screen, User } from '../types';
import { db } from '../utils/firebaseConfig';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';

interface SessionContextType {
  sessionConfig: SessionConfig;
  partner: Partner | null;
  sessionId: string | null;
  setSessionConfig: (config: SessionConfig) => void;
  setPartner: (partner: Partner | null) => void;
  setSessionId: (id: string | null) => void;
  handleStartMatch: (config: SessionConfig, user: User | null) => Promise<void>;
  handleMatched: (partner: Partner, sessionId: string) => void;
  handleNegotiationComplete: (finalConfig: SessionConfig) => void;
  handleCancelMatch: () => void;
  handleEndSession: () => void;
}

const SessionContext = createContext<SessionContextType | undefined>(undefined);

export const SessionProvider: React.FC<{ children: React.ReactNode, setCurrentScreen: (s: Screen) => void }> = ({ children, setCurrentScreen }) => {
  const [sessionConfig, setSessionConfig] = useState<SessionConfig>({
    type: SessionType.STUDY,
    duration: SessionDuration.MIN_30,
    mode: SessionMode.DEEP_WORK,
    preTalkMinutes: 5,
    postTalkMinutes: 5
  });
  const [partner, setPartner] = useState<Partner | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);

  const handleStartMatch = async (config: SessionConfig, user: User | null) => {
    setSessionConfig(config);

    // TEST MODE: Skip matching for admins AND create a dummy session doc
    if (config.duration === SessionDuration.TEST && (user?.role === 'admin' || user?.role === 'dev')) {
      const botId = 'bot-' + Date.now();
      const botPartner: Partner = {
        id: botId,
        name: 'Test Bot',
        type: config.type
      };

      const testSessionId = `TEST_${user.id}_${Date.now()}`;

      try {
          // Create a real document so LiveSession listeners have something to sync with
          await setDoc(doc(db, 'sessions', testSessionId), {
              type: config.type,
              config,
              participants: [user.id, botId],
              participantInfo: [
                  { userId: user.id, displayName: user.name, photoURL: user.avatar || '' },
                  { userId: botId, displayName: 'Test Bot', photoURL: '' }
              ],
              createdAt: serverTimestamp(),
              started: true,
              phase: 'ICEBREAKER', // Initialize phase so timer starts
              status: 'active'
          });

          setPartner(botPartner);
          setSessionId(testSessionId);
          setCurrentScreen(Screen.SESSION); // Skip matching & negotiation
      } catch (e) {
          console.error("Failed to create test session:", e);
          alert("Error starting test mode. Check console.");
      }
    } else {
      // NORMAL USER FLOW
      setCurrentScreen(Screen.MATCHING);
    }
  };

  const handleMatched = (partner: Partner, sessionId: string) => {
    console.log(`[SESSION_CONTEXT] Match found! Partner:`, partner, 'SessionId:', sessionId);
    setPartner(partner);
    setSessionId(sessionId);
    setCurrentScreen(Screen.NEGOTIATION);
  };

  const handleNegotiationComplete = (finalConfig: SessionConfig) => {
    setSessionConfig(finalConfig);
    setCurrentScreen(Screen.SESSION);
  };

  const handleCancelMatch = () => {
    setPartner(null);
    setSessionId(null);
    setCurrentScreen(Screen.DASHBOARD);
  };

  const handleEndSession = () => {
    setPartner(null);
    setSessionId(null);
    setCurrentScreen(Screen.DASHBOARD);
  };

  return (
    <SessionContext.Provider value={{
      sessionConfig,
      partner,
      sessionId,
      setSessionConfig,
      setPartner,
      setSessionId,
      handleStartMatch,
      handleMatched,
      handleNegotiationComplete,
      handleCancelMatch,
      handleEndSession
    }}>
      {children}
    </SessionContext.Provider>
  );
};

export const useSession = () => {
  const context = useContext(SessionContext);
  if (context === undefined) {
    throw new Error('useSession must be used within a SessionProvider');
  }
  return context;
};
