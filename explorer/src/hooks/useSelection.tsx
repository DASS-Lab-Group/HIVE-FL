import React, { createContext, useContext, useMemo, useState, useCallback } from 'react';
import type { Algorithm } from '@/types';

interface SelectionState {
  highlightedAlgorithm: Algorithm | null;
  setHighlightedAlgorithm: (a: Algorithm | null) => void;
  toggleAlgorithm: (a: Algorithm) => void;
}

const SelectionContext = createContext<SelectionState | null>(null);

export function SelectionProvider({ children }: { children: React.ReactNode }) {
  const [highlightedAlgorithm, setHighlightedAlgorithm] = useState<Algorithm | null>(null);

  const toggleAlgorithm = useCallback((a: Algorithm) => {
    setHighlightedAlgorithm((cur) => (cur === a ? null : a));
  }, []);

  const value = useMemo(
    () => ({ highlightedAlgorithm, setHighlightedAlgorithm, toggleAlgorithm }),
    [highlightedAlgorithm, toggleAlgorithm]
  );

  return <SelectionContext.Provider value={value}>{children}</SelectionContext.Provider>;
}

export function useSelection() {
  const ctx = useContext(SelectionContext);
  if (!ctx) throw new Error('useSelection must be used within SelectionProvider');
  return ctx;
}
