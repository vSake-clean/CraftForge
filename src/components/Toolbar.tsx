import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { redo, requestView, setState, setTool, undo, updateSettings, useStore } from '../store';
import {
  addPrimitive, exportBomCsv, exportModel, exportScreenshot, importModels, newProject, openProjectFile, saveProject,
} from '../actions';
import { PRIMITIVES } from '../lib/geometry';
import type { PrimitiveKind, Tool } from '../types';
import { Icon } from './Icon';

function Menu({ label, icon, children }: { label: string; icon: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, [open]);
  return (
    <div className="menu" ref={ref}>
      <button className={open ? 'active' : ''} onClick={() => setOpen(!open)}>
        {icon}
        <span>{label}</span>
        <Icon name="chevron" size={12} />
      </button>
      {open && (
        <div className="menu-pop" onClick={() => setOpen(false)}>
          {children}
        </div>
      )}
    </div>
  );
}

const TOOLS: { tool: Tool; icon: string; label: string; key: string; title: string }[] = [
  { tool: 'select', icon: 'cursor', label: 'Zaznacz', key: 'V', title: 'Zaznaczanie, przesuwanie i obracanie' },
  { tool: 'mate', icon: 'mate', label: 'Dopasuj', key: 'A', title: 'Przyłóż powierzchnię jednej części do drugiej' },
  { tool: 'weld', icon: 'weld', label: 'Spaw', key: 'J', title: 'Połącz dwie części spoiną' },
  { tool: 'bolt', icon: 'bolt', label: 'Śruba', key: 'B', title: 'Skręć pakiet części śrubą z nakrętką' },
  { tool: 'measure', icon: 'ruler', label: 'Pomiar', key: 'M', title: 'Zmierz odległość między punktami' },
];

export function Toolbar() {
  const s = useStore(
    useShallow((st) => ({
      tool: st.tool, gizmoMode: st.gizmoMode, settings: st.settings, canUndo: st.past.length > 0,
      canRedo: st.future.length > 0, hasSel: !!st.selectedId, mateFlip: st.mateFlip, mateGap: st.mateGap, bomOpen: st.bomOpen,
    })),
  );
  return (
    <div className="toolbar">
      <div className="tb-group">
        <div className="brand">
          <Icon name="logo" size={20} />
          <span>CraftForge</span>
        </div>
        <Menu label="Plik" icon={<Icon name="file" />}>
          <button onClick={newProject}>Nowy projekt <kbd>Ctrl+N</kbd></button>
          <button onClick={openProjectFile}>Otwórz… <kbd>Ctrl+O</kbd></button>
          <button onClick={() => saveProject()}>Zapisz <kbd>Ctrl+S</kbd></button>
          <button onClick={() => saveProject(true)}>Zapisz jako… <kbd>Ctrl+Shift+S</kbd></button>
          <hr />
          <button onClick={() => exportModel('stl')}>Eksport STL (całość)</button>
          <button onClick={() => exportModel('stl', true)} disabled={!s.hasSel}>Eksport STL (zaznaczony zespół)</button>
          <button onClick={() => exportModel('glb')}>Eksport GLB</button>
          <button onClick={() => exportModel('obj')}>Eksport OBJ</button>
          <button onClick={exportBomCsv}>Zestawienie BOM (CSV)</button>
          <button onClick={exportScreenshot}>Zrzut widoku (PNG)</button>
        </Menu>
        <button className="primary" onClick={importModels} title="Import STL / OBJ / GLB / STEP / IGES (Ctrl+I)">
          <Icon name="import" />
          <span>Importuj model</span>
        </button>
        <Menu label="Profil" icon={<Icon name="tube" />}>
          {(Object.keys(PRIMITIVES) as PrimitiveKind[]).map((k) => (
            <button key={k} onClick={() => addPrimitive(k)}>{PRIMITIVES[k].label}</button>
          ))}
        </Menu>
      </div>

      <div className="tb-group">
        {TOOLS.map((t) => (
          <button
            key={t.tool}
            className={`tool-btn ${s.tool === t.tool ? 'active' : ''}`}
            onClick={() => setTool(t.tool)}
            title={`${t.title} (${t.key})`}
          >
            <Icon name={t.icon} />
            <span>{t.label}</span>
          </button>
        ))}
      </div>

      <div className="tb-group">
        {s.tool === 'select' && (
          <div className="seg">
            <button className={s.gizmoMode === 'translate' ? 'active' : ''} onClick={() => setState({ gizmoMode: 'translate' })} title="Przesuwanie (W)">
              <Icon name="move" />
            </button>
            <button className={s.gizmoMode === 'rotate' ? 'active' : ''} onClick={() => setState({ gizmoMode: 'rotate' })} title="Obrót (E)">
              <Icon name="rotate" />
            </button>
            <button
              onClick={() => updateSettings({ gizmoSpace: s.settings.gizmoSpace === 'world' ? 'local' : 'world' })}
              title="Układ osi gizma: globalny / lokalny części (Q)"
              className="txt"
            >
              {s.settings.gizmoSpace === 'world' ? 'Glob.' : 'Lok.'}
            </button>
          </div>
        )}
        {s.tool === 'mate' && (
          <div className="seg">
            <button className={!s.mateFlip ? 'active txt' : 'txt'} onClick={() => setState({ mateFlip: false })} title="Powierzchnie stykają się ze sobą">
              Styk
            </button>
            <button className={s.mateFlip ? 'active txt' : 'txt'} onClick={() => setState({ mateFlip: true })} title="Powierzchnie leżą w jednej płaszczyźnie, w tym samym kierunku">
              Wyrównaj
            </button>
            <label className="inline-num" title="Odstęp między powierzchniami">
              odstęp
              <input type="number" value={s.mateGap} onChange={(e) => setState({ mateGap: Number(e.target.value) || 0 })} />
              mm
            </label>
          </div>
        )}
        {s.tool !== 'select' && (
          <label className="select-inline" title="Przyciąganie wskazywanego punktu">
            <Icon name="magnet" />
            <select value={s.settings.pickSnap} onChange={(e) => updateSettings({ pickSnap: e.target.value as never })}>
              <option value="surface">Powierzchnia</option>
              <option value="vertex">Wierzchołek</option>
              <option value="edge">Środek krawędzi</option>
            </select>
          </label>
        )}
        <label className="select-inline" title="Skok przesuwania gizmem">
          <Icon name="grid" />
          <select value={s.settings.gridSnap} onChange={(e) => updateSettings({ gridSnap: Number(e.target.value) })}>
            <option value={0}>bez skoku</option>
            {[0.1, 0.5, 1, 5, 10, 25, 50, 100].map((v) => (
              <option key={v} value={v}>{v} mm</option>
            ))}
          </select>
        </label>
        <label className="select-inline" title="Skok obrotu gizmem">
          <Icon name="angle" />
          <select value={s.settings.angleSnap} onChange={(e) => updateSettings({ angleSnap: Number(e.target.value) })}>
            <option value={0}>bez skoku</option>
            {[1, 5, 15, 45, 90].map((v) => (
              <option key={v} value={v}>{v}°</option>
            ))}
          </select>
        </label>
      </div>

      <div className="tb-group right">
        <button onClick={undo} disabled={!s.canUndo} title="Cofnij (Ctrl+Z)"><Icon name="undo" /></button>
        <button onClick={redo} disabled={!s.canRedo} title="Ponów (Ctrl+Y)"><Icon name="redo" /></button>
        <Menu label="Widok" icon={<Icon name="eye" />}>
          <button onClick={() => requestView('fit')}>Dopasuj wszystko <kbd>F</kbd></button>
          <button onClick={() => requestView('selection')} disabled={!s.hasSel}>Pokaż zaznaczone <kbd>Shift+F</kbd></button>
          <hr />
          <button onClick={() => requestView('iso')}>Izometria <kbd>0</kbd></button>
          <button onClick={() => requestView('zoomIn')}>Przybliż <kbd>=</kbd></button>
          <button onClick={() => requestView('zoomOut')}>Oddal <kbd>-</kbd></button>
          <button onClick={() => requestView('front')}>Przód <kbd>1</kbd></button>
          <button onClick={() => requestView('right')}>Prawy bok <kbd>3</kbd></button>
          <button onClick={() => requestView('left')}>Lewy bok</button>
          <button onClick={() => requestView('back')}>Tył</button>
          <button onClick={() => requestView('top')}>Góra <kbd>7</kbd></button>
          <hr />
          <button onClick={() => updateSettings({ showEdges: !s.settings.showEdges })}>
            {s.settings.showEdges ? '✓ ' : ''}Krawędzie
          </button>
        </Menu>
        <button className={s.bomOpen ? 'active' : ''} onClick={() => setState({ bomOpen: !s.bomOpen })} title="Zestawienie materiałów">
          <Icon name="list" />
          <span>BOM</span>
        </button>
      </div>
    </div>
  );
}
