import { createContext, useContext, useEffect, useRef, type ComponentType } from 'react';
import { create } from 'zustand';
import { backButton, haptic, setMainButton, type MainButtonCfg } from './tg';

export type Params = Record<string, any>;

export interface Layer {
  id: number;
  kind: 'page' | 'sheet';
  name: string;
  params: Params;
  state: 'enter' | 'idle' | 'exit';
}

interface NavState {
  layers: Layer[];
  push: (name: string, params?: Params) => void;
  replace: (name: string, params?: Params) => void;
  reset: (name: string, params?: Params) => void;
  sheet: (name: string, params?: Params) => void;
  back: () => void;
  closeSheets: () => void;
  close: (id: number) => void;
}

const ANIM = 300;
let seq = 0;
const mk = (kind: Layer['kind'], name: string, params: Params = {}, state: Layer['state'] = 'enter'): Layer => ({
  id: ++seq,
  kind,
  name,
  params,
  state,
});

const settle = (id: number) =>
  window.setTimeout(() => {
    useNav.setState((s) => ({ layers: s.layers.map((l) => (l.id === id && l.state === 'enter' ? { ...l, state: 'idle' } : l)) }));
  }, ANIM);

const removeLater = (id: number) =>
  window.setTimeout(() => {
    useNav.setState((s) => ({ layers: s.layers.filter((l) => l.id !== id) }));
  }, ANIM);

export const useNav = create<NavState>((set, get) => ({
  layers: [mk('page', 'home', {}, 'idle')],

  push(name, params) {
    const sheets = get().layers.filter((l) => l.kind === 'sheet' && l.state !== 'exit');
    sheets.forEach((l) => get().close(l.id));
    const layer = mk('page', name, params);
    set((s) => ({ layers: [...s.layers, layer] }));
    settle(layer.id);
  },

  replace(name, params) {
    const layer = mk('page', name, params, 'idle');
    set((s) => {
      const pages = s.layers.filter((l) => l.kind === 'page' && l.state !== 'exit');
      const top = pages[pages.length - 1];
      return { layers: [...s.layers.filter((l) => l !== top && l.kind === 'page'), layer] };
    });
  },

  reset(name, params) {
    const layer = mk('page', name, params, 'idle');
    set({ layers: name === 'home' ? [layer] : [mk('page', 'home', {}, 'idle'), layer] });
  },

  sheet(name, params) {
    const layer = mk('sheet', name, params);
    set((s) => ({ layers: [...s.layers, layer] }));
    settle(layer.id);
  },

  back() {
    const live = get().layers.filter((l) => l.state !== 'exit');
    if (live.length <= 1) return;
    get().close(live[live.length - 1].id);
  },

  closeSheets() {
    get()
      .layers.filter((l) => l.kind === 'sheet' && l.state !== 'exit')
      .forEach((l) => get().close(l.id));
  },

  close(id) {
    const l = get().layers.find((x) => x.id === id);
    if (!l || l.state === 'exit') return;
    if (l.kind === 'page' && get().layers.filter((x) => x.kind === 'page' && x.state !== 'exit').length <= 1) return;
    set((s) => ({ layers: s.layers.map((x) => (x.id === id ? { ...x, state: 'exit' } : x)) }));
    removeLater(id);
  },
}));

export const nav = {
  push: (name: string, params?: Params) => useNav.getState().push(name, params),
  replace: (name: string, params?: Params) => useNav.getState().replace(name, params),
  reset: (name: string, params?: Params) => useNav.getState().reset(name, params),
  sheet: (name: string, params?: Params) => useNav.getState().sheet(name, params),
  back: () => useNav.getState().back(),
  closeSheets: () => useNav.getState().closeSheets(),
};

export const topLayer = (layers: Layer[]) => {
  for (let i = layers.length - 1; i >= 0; i--) if (layers[i].state !== 'exit') return layers[i];
  return undefined;
};

// ───────── per-layer MainButton ─────────

const buttons = new Map<number, MainButtonCfg | null>();
const syncMainButton = () => {
  const top = topLayer(useNav.getState().layers);
  setMainButton(top ? buttons.get(top.id) || null : null);
};

const syncBack = () => {
  const live = useNav.getState().layers.filter((l) => l.state !== 'exit');
  backButton.set(live.length > 1, () => {
    haptic.impact('light');
    useNav.getState().back();
  });
};

useNav.subscribe(() => {
  syncMainButton();
  syncBack();
});
queueMicrotask(syncBack);

export const LayerCtx = createContext<{ id: number; kind: Layer['kind']; depth: number }>({ id: 0, kind: 'page', depth: 0 });
export const useLayer = () => useContext(LayerCtx);

/** Declares the bottom call-to-action for the current page or sheet (null hides it). */
export const useMainButton = (cfg: MainButtonCfg | null) => {
  const { id } = useLayer();
  useEffect(() => {
    buttons.set(id, cfg);
    syncMainButton();
  });
  useEffect(
    () => () => {
      buttons.delete(id);
      syncMainButton();
    },
    [id],
  );
};

/** True while this layer is the one the user sees on top. */
export const useIsTop = () => {
  const { id } = useLayer();
  return useNav((s) => topLayer(s.layers)?.id === id);
};

/** Runs fn every time the layer becomes the visible top again (e.g. after a sheet closes). */
export const useOnFocus = (fn: () => void) => {
  const top = useIsTop();
  const first = useRef(true);
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (top) ref.current();
  }, [top]);
};

export type Screen = ComponentType<{ params: Params }>;
