import { useEffect, useState, useSyncExternalStore } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

export type View = "mini" | "normal" | "large";

export type Theme = "green" | "teal" | "blue" | "violet" | "pink" | "orange" | "yellow";

export interface Settings {
  view: View;
  theme: Theme;
  positionLocked: boolean;
  autostart: boolean;
}

/** Ajustes de la app. También cambian desde la bandeja. */
export function useSettings() {
  const [settings, setSettings] = useState<Settings | null>(null);
  useEffect(() => {
    void invoke<Settings>("get_settings").then(setSettings);
    const unlisten = listen<Settings>("settings", (e) => setSettings(e.payload));
    return () => void unlisten.then((stop) => stop());
  }, []);
  return settings;
}

export const setView = (view: View) => void invoke("set_view", { view });
export const setTheme = (theme: Theme) => void invoke("set_theme", { theme });
export const setPositionLocked = (locked: boolean) => void invoke("set_position_locked", { locked });
export const setAutostart = (enabled: boolean) => void invoke("set_autostart", { enabled });
export const startDrag = () => void invoke("start_drag");

/** Aplica el color guardado y sus cambios. Termina cuando ya está puesto. */
export async function applyTheme() {
  const apply = ({ theme }: Settings) => {
    document.documentElement.dataset.theme = theme;
  };
  void listen<Settings>("settings", (e) => apply(e.payload));
  apply(await invoke<Settings>("get_settings"));
}

function subscribe(onChange: () => void) {
  window.addEventListener("resize", onChange);
  return () => window.removeEventListener("resize", onChange);
}

function currentView(): View {
  if (window.innerHeight < 200) return "mini";
  return window.innerWidth > 500 ? "large" : "normal";
}

/** Diseño según las medidas de la ventana, para que ambos cambien a la vez. */
export function useView() {
  return useSyncExternalStore(subscribe, currentView);
}
