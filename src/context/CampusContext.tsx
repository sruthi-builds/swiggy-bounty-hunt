import React, { createContext, useContext, useEffect, useState } from 'react';
import { DEFAULT_CAMPUSES, DEFAULT_REWARD_RULES, SNUC_CAMPUS } from '../config/defaultCampus';
import { subscribeCampuses, subscribeRewardRules } from '../services/dataService';
import { CampusConfig, RewardRulesConfig } from '../types';

interface CampusContextValue {
  campuses: CampusConfig[];
  selectedCampus: CampusConfig;
  setSelectedCampusId: (id: string) => void;
  rewardRules: RewardRulesConfig;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
}

const CampusContext = createContext<CampusContextValue | null>(null);

export const CampusProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [campuses, setCampuses] = useState<CampusConfig[]>(DEFAULT_CAMPUSES);
  const [selectedCampusId, setSelectedCampusId] = useState<string>(SNUC_CAMPUS.id);
  const [rewardRules, setRewardRules] = useState<RewardRulesConfig>(DEFAULT_REWARD_RULES);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    const u1 = subscribeCampuses(setCampuses);
    const u2 = subscribeRewardRules(setRewardRules);
    return () => {
      u1();
      u2();
    };
  }, []);

  const selectedCampus =
    campuses.find((c) => c.id === selectedCampusId) ?? campuses[0] ?? SNUC_CAMPUS;

  return (
    <CampusContext.Provider
      value={{
        campuses,
        selectedCampus,
        setSelectedCampusId,
        rewardRules,
        searchQuery,
        setSearchQuery,
      }}
    >
      {children}
    </CampusContext.Provider>
  );
};

export function useCampus() {
  const ctx = useContext(CampusContext);
  if (!ctx) throw new Error('useCampus must be used inside CampusProvider');
  return ctx;
}
