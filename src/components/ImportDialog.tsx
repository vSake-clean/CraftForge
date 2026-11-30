import { useImport, confirmImport, type PendingImport } from '../actions';
import { UNIT_SCALE, type Unit } from '../lib/importers';
import { fmt } from '../lib/math';

function finalSize(it: PendingImport) {
  const k = UNIT_SCALE[it.unit];
  const [x, y, z] = it.rawSize.map((v) => v * k);
  return it.yUp ? [x, z, y] : [x, y, z];
}

export function ImportDialog() {
  const items = useImport((s) => s.items);
  if (!items.length) return null;
  const update = (key: string, patch: Partial<PendingImport>) =>
    useImport.setState({ items: items.map((i) => (i.key === key ? { ...i, ...patch } : i)) });
  return (
    <div className="modal-back">
      <div className="modal">
        <h3>Import modeli</h3>
        <p className="hint">
          Sprawdź, czy wymiary się zgadzają. Pliki STL, OBJ i GLB nie zapisują jednostek. Jeśli hulajnoga wychodzi na 1,2 mm zamiast 1200 mm, zmień jednostkę.
        </p>
        <table className="import-table">
          <thead>
            <tr>
              <th>Plik</th>
              <th>Jednostka pliku</th>
              <th>Oś pionowa</th>
              <th>Wymiary po imporcie</th>
            </tr>
          </thead>
          <tbody>
            {items.map((it) => (
              <tr key={it.key}>
                <td>
                  <input value={it.name} onChange={(e) => update(it.key, { name: e.target.value })} />
                  <small>{it.format.toUpperCase()}</small>
                </td>
                <td>
                  <select value={it.unit} onChange={(e) => update(it.key, { unit: e.target.value as Unit })} disabled={it.format === 'step' || it.format === 'iges'}>
                    <option value="mm">mm</option>
                    <option value="cm">cm</option>
                    <option value="m">m</option>
                    <option value="in">cal</option>
                  </select>
                </td>
                <td>
                  <select value={it.yUp ? 'y' : 'z'} onChange={(e) => update(it.key, { yUp: e.target.value === 'y' })}>
                    <option value="z">Z (CAD)</option>
                    <option value="y">Y (grafika/gry)</option>
                  </select>
                </td>
                <td className="dims">{finalSize(it).map((v) => fmt(v)).join(' × ')} mm</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="modal-btns">
          <button onClick={() => useImport.setState({ items: [] })}>Anuluj</button>
          <button className="primary" onClick={confirmImport} autoFocus>
            Importuj
          </button>
        </div>
      </div>
    </div>
  );
}
