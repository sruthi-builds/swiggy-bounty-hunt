import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { SwiggyMcpHealth, SwiggyMcpMode } from '../types';
import { checkSwiggyMcpHealth, getMcpMode, setMcpMode as persistMcpMode } from '../services/swiggyMcp';

interface SwiggyMcpContextValue {
  mode: SwiggyMcpMode;
  setMode: (mode: SwiggyMcpMode) => void;
  health: SwiggyMcpHealth | null;
  refreshHealth: () => Promise<void>;
}

const SwiggyMcpContext = createContext<SwiggyMcpContextValue | null>(null);

export const SwiggyMcpProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [mode, setModeState] = useState<SwiggyMcpMode>(() => getMcpMode());
  const [health, setHealth] = useState<SwiggyMcpHealth | null>(null);

  const refreshHealth = useCallback(async () => {
    const h = await checkSwiggyMcpHealth();
    setHealth(h);
  }, []);

  useEffect(() => {
    refreshHealth();
  }, [refreshHealth]);

  const setMode = useCallback((next: SwiggyMcpMode) => {
    persistMcpMode(next);
    setModeState(next);
  }, []);

  return (
    <SwiggyMcpContext.Provider value={{ mode, setMode, health, refreshHealth }}>
      {children}
    </SwiggyMcpContext.Provider>
  );
};

export function useSwiggyMcp() {
  const ctx = useContext(SwiggyMcpContext);
  if (!ctx) throw new Error('useSwiggyMcp must be used inside SwiggyMcpProvider');
  return ctx;
}
