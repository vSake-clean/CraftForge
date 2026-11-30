import { useShallow } from 'zustand/react/shallow';
import {
  allGroups, clearMeasures, removeMeasure, requestView, select, selectConnection, updatePart, useStore,
} from '../store';
import { fmt, v3 } from '../lib/math';
import { Icon } from './Icon';

export function Sidebar() {
  const { parts, partOrder, connections, measures, selectedId, selectedConnId } = useStore(
    useShallow((s) => ({
      parts: s.parts, partOrder: s.partOrder, connections: s.connections, measures: s.measures,
      selectedId: s.selectedId, selectedConnId: s.selectedConnId,
    })),
  );
  void partOrder;
  const groups = allGroups();
  const conns = Object.values(connections);

  const row = (id: string, nested: boolean) => {
    const p = parts[id];
    return (
      <div
        key={id}
        className={`tree-row ${selectedId === id ? 'sel' : ''} ${nested ? 'nested' : ''} ${p.visible ? '' : 'hidden'}`}
        onClick={() => select(id)}
        onDoubleClick={() => requestView('selection')}
      >
        <Icon name={p.prim ? 'tube' : 'cube'} size={14} />
        <span className="name">{p.name}</span>
        <button
          className="icon-btn"
          title={p.visible ? 'Ukryj' : 'Pokaż'}
          onClick={(e) => {
            e.stopPropagation();
            updatePart(id, { visible: !p.visible });
          }}
        >
          <Icon name={p.visible ? 'eye' : 'eyeOff'} size={14} />
        </button>
      </div>
    );
  };

  return (
    <aside className="sidebar">
      <section>
        <h3>
          Części <span className="count">{Object.keys(parts).length}</span>
        </h3>
        {groups.length === 0 && <p className="empty">Zaimportuj model (Ctrl+I) albo dodaj profil, żeby zacząć.</p>}
        <div className="tree">
          {groups.map((g, i) =>
            g.length === 1 ? (
              row(g[0], false)
            ) : (
              <div key={g[0]} className="tree-group">
                <div className="tree-group-head">
                  <Icon name="group" size={14} />
                  Zespół {i + 1} <span className="count">{g.length} cz.</span>
                </div>
                {g.map((id) => row(id, true))}
              </div>
            ),
          )}
        </div>
      </section>

      <section>
        <h3>
          Połączenia <span className="count">{conns.length}</span>
        </h3>
        {conns.length === 0 && <p className="empty">Użyj narzędzia Spaw (J) lub Śruba (B).</p>}
        <div className="tree">
          {conns.map((c) => {
            const label =
              c.type === 'bolt'
                ? `${c.bolt!.size}×${c.bolt!.length} kl. ${c.bolt!.grade}`
                : `Spoina ${c.weld!.kind === 'circular' ? 'obwodowa' : c.weld!.kind === 'butt' ? 'czołowa' : 'pachwinowa'} a${c.weld!.a}`;
            const names = c.partIds.map((id) => parts[id]?.name ?? '?').join(' + ');
            return (
              <div key={c.id} className={`tree-row ${selectedConnId === c.id ? 'sel' : ''}`} onClick={() => selectConnection(c.id)} title={names}>
                <Icon name={c.type === 'bolt' ? 'bolt' : 'weld'} size={14} />
                <span className="name">
                  {label}
                  <small>{names}</small>
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {measures.length > 0 && (
        <section>
          <h3>
            Pomiary
            <button className="link" onClick={clearMeasures}>wyczyść</button>
          </h3>
          <div className="tree">
            {measures.map((m) => (
              <div key={m.id} className="tree-row">
                <Icon name="ruler" size={14} />
                <span className="name">{fmt(v3(m.a).distanceTo(v3(m.b)), 2)} mm</span>
                <button className="icon-btn" onClick={() => removeMeasure(m.id)} title="Usuń pomiar">
                  <Icon name="x" size={14} />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </aside>
  );
}
