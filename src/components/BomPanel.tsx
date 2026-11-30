import { useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { setState, useStore } from '../store';
import { computeBom } from '../lib/bom';
import { exportBomCsv } from '../actions';
import { fmt } from '../lib/math';
import { Icon } from './Icon';

export function BomPanel() {
  const doc = useStore(
    useShallow((s) => ({ assets: s.assets, parts: s.parts, partOrder: s.partOrder, connections: s.connections, measures: s.measures })),
  );
  const { rows, totalKg, weldLength } = useMemo(() => computeBom(doc), [doc]);
  return (
    <div className="bom">
      <div className="bom-head">
        <h3>Zestawienie materiałów (BOM)</h3>
        <span className="sum">
          Masa całkowita <b>{fmt(totalKg, 2)} kg</b>
          {weldLength > 0 && <> · spoiny {fmt(weldLength / 1000, 2)} m</>}
        </span>
        <button onClick={exportBomCsv}>
          <Icon name="import" /> CSV
        </button>
        <button className="icon-btn" onClick={() => setState({ bomOpen: false })} title="Zamknij">
          <Icon name="x" />
        </button>
      </div>
      <div className="bom-table">
        <table>
          <thead>
            <tr>
              <th>Lp.</th>
              <th>Nazwa</th>
              <th>Specyfikacja</th>
              <th>Materiał</th>
              <th className="r">Ilość</th>
              <th className="r">Masa jedn.</th>
              <th className="r">Masa razem</th>
              <th>Uwagi</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.pos}>
                <td>{r.pos}</td>
                <td>{r.name}</td>
                <td>{r.spec}</td>
                <td>{r.material}</td>
                <td className="r">
                  {r.qty} {r.unit}
                </td>
                <td className="r">{r.unitMassKg ? `${fmt(r.unitMassKg, 3)} kg` : '–'}</td>
                <td className="r">{r.totalMassKg ? `${fmt(r.totalMassKg, 3)} kg` : '–'}</td>
                <td className="muted">{r.note}</td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={8} className="muted">Brak elementów.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
