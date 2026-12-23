"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";

interface SettingsDirtyContextValue {
  isDirty: boolean;
  setCardDirty: (cardId: string, dirty: boolean) => void;
  confirmLeaveIfDirty: () => boolean;
}

const SettingsDirtyContext = createContext<SettingsDirtyContextValue>({
  isDirty: false,
  setCardDirty: () => {},
  confirmLeaveIfDirty: () => true,
});

export function SettingsDirtyProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [dirtyCards, setDirtyCards] = useState<Record<string, boolean>>({});
  const isDirty = Object.values(dirtyCards).some(Boolean);

  const setCardDirty = useCallback((cardId: string, dirty: boolean) => {
    setDirtyCards((prev) => {
      if (Boolean(prev[cardId]) === dirty) return prev;
      return { ...prev, [cardId]: dirty };
    });
  }, []);

  const confirmLeaveIfDirty = useCallback(() => {
    if (!isDirty) return true;
    return window.confirm(
      "You have unsaved changes. Leave this tab without saving?",
    );
  }, [isDirty]);

  useEffect(() => {
    if (!isDirty) return;
    function handleBeforeUnload(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = "";
    }
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [isDirty]);

  return (
    <SettingsDirtyContext.Provider
      value={{ isDirty, setCardDirty, confirmLeaveIfDirty }}
    >
      {children}
    </SettingsDirtyContext.Provider>
  );
}

export function useSettingsDirty() {
  return useContext(SettingsDirtyContext);
}

