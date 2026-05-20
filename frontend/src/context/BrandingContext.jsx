import { createContext, useContext, useEffect, useState, useCallback, useMemo } from "react";
import axios from "axios";
import { API } from "../lib/api";

const BrandingContext = createContext({ bg: null, sound: null, refresh: () => {}, setBg: () => {}, setSound: () => {} });

export function BrandingProvider({ children }) {
  const [bg, setBgState] = useState(null);
  const [sound, setSoundState] = useState(null);

  const refresh = useCallback(async () => {
    try {
      const { data } = await axios.get(`${API}/branding`);
      setBgState(data?.background_image_url || null);
      setSoundState(data?.welcome_sound_url || null);
    } catch {
      setBgState(null);
      setSoundState(null);
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  // Apply CSS variable to <html> so all pages can use it
  useEffect(() => {
    const el = document.documentElement;
    if (bg) {
      el.style.setProperty("--site-bg", `url(${JSON.stringify(bg).replace(/^"|"$/g, "")})`);
      el.classList.add("has-site-bg");
    } else {
      el.style.removeProperty("--site-bg");
      el.classList.remove("has-site-bg");
    }
  }, [bg]);

  const value = useMemo(() => ({ bg, sound, refresh, setBg: setBgState, setSound: setSoundState }), [bg, sound, refresh]);
  return <BrandingContext.Provider value={value}>{children}</BrandingContext.Provider>;
}

export function useBranding() {
  return useContext(BrandingContext);
}
