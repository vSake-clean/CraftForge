import { useEffect } from 'react';
import { useShallow } from 'zustand/react/shallow';
import {
  deleteConnection, deletePart, duplicatePart, getState, redo, requestView, setState, setTool, undo, updateSettings, useStore,
} from './store';
import { importFiles, importModels, newProject, openProjectFile, saveProject } from './actions';
import { computeBom } from './lib/bom';
import { fmt } from './lib/math';
import { isDesktop } from './lib/platform';
import { Toolbar } from './components/Toolbar';
import { Sidebar } from './components/Sidebar';
import { Inspector } from './components/Inspector';
import { Viewport } from './components/Viewport';
import { BomPanel } from './components/BomPanel';
import { ImportDialog } from './components/ImportDialog';

export function App() {
  const bomOpen = useStore((s) => s.bomOpen);
  useShortcuts();
  useTitle();
  return (
    <div
      className="app"
      onDragOver={(e) => e.preventDefault()}
      onDrop={async (e) => {
        e.preventDefault();
        const files = [...e.dataTransfer.files];
        await importFiles(await Promise.all(files.map(async (f) => ({ name: f.name, data: new Uint8Array(await f.arrayBuffer()) }))));
      }}
    >
      <Toolbar />
      <div className="main">
        <Sidebar />
        <div className="center">
          <Viewport />
          {bomOpen && <BomPanel />}
        </div>
        <Inspector />
      </div>
      <StatusBar />
      <ImportDialog />
      <Toasts />
      <Busy />
    </div>
  );
}

function StatusBar() {
  const s = useStore(useShallow((st) => ({ assets: st.assets, parts: st.parts, partOrder: st.partOrder, connections: st.connections, measures: st.measures })));
  const name = useStore((st) => st.projectName + (st.dirty ? ' •' : ''));
  const { totalKg } = computeBom(s);
  const conns = Object.values(s.connections);
  return (
    <footer className="statusbar">
      <span>{name}</span>
      <span>{Object.keys(s.parts).length} części</span>
      <span>{conns.filter((c) => c.type === 'weld').length} spoin</span>
      <span>{conns.filter((c) => c.type === 'bolt').length} śrub</span>
      <span className="grow" />
      <span>Masa: <b>{fmt(totalKg, 2)} kg</b></span>
      <span className="muted">jednostki: mm · oś Z w górę{isDesktop() ? '' : ' · tryb przeglądarki'}</span>
    </footer>
  );
}

function Toasts() {
  const toasts = useStore((s) => s.toasts);
  return (
    <div className="toasts">
      {toasts.map((t) => (
        <div key={t.id} className={`toast ${t.kind}`}>{t.text}</div>
      ))}
    </div>
  );
}

function Busy() {
  const busy = useStore((s) => s.busy);
  if (!busy) return null;
  return (
    <div className="busy">
      <div className="spinner" />
      {busy}
    </div>
  );
}

function useTitle() {
  const t = useStore((s) => `${s.dirty ? '• ' : ''}${s.projectName} – CraftForge`);
  const dirty = useStore((s) => s.dirty);
  useEffect(() => void (document.title = t), [t]);
  useEffect(() => window.craftforge?.setDirty(dirty), [dirty]);
}

function useShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.closest('input, select, textarea')) return;
      const s = getState();
      const ctrl = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      if (ctrl) {
        const map: Record<string, () => void> = {
          z: () => (e.shiftKey ? redo() : undo()),
          y: redo,
          s: () => saveProject(e.shiftKey),
          o: openProjectFile,
          n: newProject,
          i: importModels,
          d: () => s.selectedId && duplicatePart(s.selectedId),
        };
        if (map[k]) {
          e.preventDefault();
          map[k]();
        }
        return;
      }
      switch (k) {
        case 'escape':
          if (s.tool !== 'select') setTool('select');
          else setState({ selectedId: null, selectedConnId: null });
          break;
        case 'delete':
        case 'backspace':
          if (s.selectedId) deletePart(s.selectedId);
          else if (s.selectedConnId) deleteConnection(s.selectedConnId);
          break;
        case 'v': setTool('select'); break;
        case 'a': setTool('mate'); break;
        case 'j': setTool('weld'); break;
        case 'b': setTool('bolt'); break;
        case 'm': setTool('measure'); break;
        case 'w': setState({ gizmoMode: 'translate', tool: 'select' }); break;
        case 'e': setState({ gizmoMode: 'rotate', tool: 'select' }); break;
        case 'q': updateSettings({ gizmoSpace: s.settings.gizmoSpace === 'world' ? 'local' : 'world' }); break;
        case 'f': requestView(e.shiftKey && s.selectedId ? 'selection' : 'fit'); break;
        case '0': requestView('iso'); break;
        case '1': requestView('front'); break;
        case '3': requestView('right'); break;
        case '7': requestView('top'); break;
        case '=':
        case '+': requestView('zoomIn'); break;
        case '-': requestView('zoomOut'); break;
        default: return;
      }
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
