import { Suspense, useEffect, useMemo, useRef, type ReactNode, type RefObject } from 'react';
import { createContext, useContext } from 'react';
import { LayerCtx, topLayer, useNav, type Layer, type Screen } from './lib/nav';
import { Spinner } from './components/ui';

export const ScrollCtx = createContext<RefObject<HTMLDivElement | null>>({ current: null });
export const useScroller = () => useContext(ScrollCtx);

const Fallback = () => (
  <div className="pg-loading">
    <Spinner />
  </div>
);

const PageLayer = ({ layer, cls, screen, z }: { layer: Layer; cls: string; screen: Screen; z: number }) => {
  const ref = useRef<HTMLDivElement>(null);
  const Comp = screen;
  const ctx = useMemo(() => ({ id: layer.id, kind: layer.kind, depth: z }), [layer.id, layer.kind, z]);
  return (
    <LayerCtx.Provider value={ctx}>
      <ScrollCtx.Provider value={ref}>
        <div ref={ref} className={`pg ${cls}`} style={{ zIndex: z + 1 }} data-page={layer.name} aria-hidden={cls === 'pg-hidden'}>
          <Suspense fallback={<Fallback />}>
            <Comp params={layer.params} />
          </Suspense>
        </div>
      </ScrollCtx.Provider>
    </LayerCtx.Provider>
  );
};

const SheetLayer = ({ layer, screen, z }: { layer: Layer; screen: Screen; z: number }) => {
  const Comp = screen;
  const ref = useRef<HTMLDivElement>(null);
  const ctx = useMemo(() => ({ id: layer.id, kind: layer.kind, depth: z }), [layer.id, layer.kind, z]);
  return (
    <LayerCtx.Provider value={ctx}>
      <ScrollCtx.Provider value={ref}>
        <div className={`sh sh-${layer.state}`} style={{ zIndex: 100 + z }} data-sheet={layer.name}>
          <div className="sh-backdrop" onClick={() => useNav.getState().close(layer.id)} />
          <Suspense fallback={null}>
            <Comp params={layer.params} />
          </Suspense>
        </div>
      </ScrollCtx.Provider>
    </LayerCtx.Provider>
  );
};

export const Stack = ({ pages, sheets, notFound }: { pages: Record<string, Screen>; sheets: Record<string, Screen>; notFound: Screen }) => {
  const layers = useNav((s) => s.layers);
  const top = topLayer(layers);

  // lock body scroll + make background inert while a sheet is open
  const sheetOpen = layers.some((l) => l.kind === 'sheet' && l.state !== 'exit');
  useEffect(() => {
    document.documentElement.classList.toggle('has-sheet', sheetOpen);
  }, [sheetOpen]);

  const pageLayers = layers.filter((l) => l.kind === 'page');
  const live = pageLayers.filter((l) => l.state !== 'exit');
  const topPage = live[live.length - 1];
  const topIdx = topPage ? pageLayers.indexOf(topPage) : -1;
  const exiting = pageLayers.some((l, i) => l.state === 'exit' && i > topIdx);

  const out: ReactNode[] = pageLayers.map((l, i) => {
    let cls = 'pg-hidden';
    if (l.state === 'exit') cls = 'pg-exit';
    else if (i === topIdx) cls = l.state === 'enter' ? 'pg-enter' : exiting ? 'pg-reveal' : 'pg-top';
    else if (i === topIdx - 1 && topPage?.state === 'enter') cls = 'pg-cover';
    return <PageLayer key={l.id} layer={l} cls={cls} screen={pages[l.name] || notFound} z={i} />;
  });

  const sheetLayers = layers.filter((l) => l.kind === 'sheet');
  return (
    <>
      <div className="stack" data-top={top?.name}>
        {out}
      </div>
      {sheetLayers.map((l, i) => (
        <SheetLayer key={l.id} layer={l} screen={sheets[l.name] || notFound} z={i} />
      ))}
    </>
  );
};
