import { useState } from 'react';
import {
  deleteConnection, deletePart, detachPart, duplicatePart, pushHistory, requestView, rigidGroup, setPartTransform,
  updateConnection, updatePart, useStore,
} from '../store';
import { dropToFloor, rememberBoltSize, reprobeBolt } from '../actions';
import { PRIMITIVES } from '../lib/geometry';
import { MATERIAL_KEYS, MATERIALS } from '../lib/materials';
import { BOLT_SIZES, BOLT_SPECS, STANDARD_LENGTHS, recommendedLength } from '../lib/fasteners';
import { partStats } from '../lib/bom';
import { eulerDegToQuat, fmt, quatToEulerDeg } from '../lib/math';
import type { BoltParams, Connection, MaterialKey, Part, Vec3, WeldParams } from '../types';
import { NumberField } from './NumberField';
import { Icon } from './Icon';

export function Inspector() {
  const part = useStore((s) => (s.selectedId ? s.parts[s.selectedId] : null));
  const conn = useStore((s) => (s.selectedConnId ? s.connections[s.selectedConnId] : null));
  return (
    <aside className="inspector">
      {part ? <PartInspector part={part} /> : conn ? <ConnectionInspector conn={conn} /> : <Empty />}
    </aside>
  );
}

function Empty() {
  return (
    <div className="empty-inspector">
      <h3>Właściwości</h3>
      <p>Zaznacz część lub połączenie, żeby edytować wymiary, położenie, materiał i masę.</p>
      <div className="shortcuts">
        <h4>Skróty</h4>
        <dl>
          <dt>V / A / J / B / M</dt><dd>zaznacz / dopasuj / spaw / śruba / pomiar</dd>
          <dt>W / E / Q</dt><dd>przesuń / obróć / oś globalna-lokalna</dd>
          <dt>F, Shift+F</dt><dd>pokaż wszystko / zaznaczone</dd>
          <dt>0 1 3 7</dt><dd>izometria / przód / bok / góra</dd>
          <dt>Ctrl+D</dt><dd>duplikuj</dd>
          <dt>Del</dt><dd>usuń</dd>
          <dt>Ctrl+Z / Ctrl+Y</dt><dd>cofnij / ponów</dd>
          <dt>Ctrl+I</dt><dd>importuj model</dd>
        </dl>
        <p className="hint">W polach liczbowych możesz wpisywać działania, np. <code>450+2*15</code>, a strzałkami ↑↓ zmieniać wartość (z Shift ×10).</p>
      </div>
    </div>
  );
}

const AX = ['X', 'Y', 'Z'] as const;

function PartInspector({ part }: { part: Part }) {
  const assets = useStore((s) => s.assets);
  const connections = useStore((s) => s.connections);
  const [lock, setLock] = useState(true);
  const stats = partStats(part, { assets });
  const asset = part.assetId ? assets[part.assetId] : null;
  const group = rigidGroup(part.id, connections);
  const euler = quatToEulerDeg(part.quaternion);

  const setPos = (i: number, v: number) => {
    const p = [...part.position] as Vec3;
    p[i] = v;
    pushHistory();
    setPartTransform(part.id, p, part.quaternion);
  };
  const setRot = (i: number, v: number) => {
    const e = [...euler] as Vec3;
    e[i] = v;
    pushHistory();
    setPartTransform(part.id, part.position, eulerDegToQuat(e));
  };
  const setDim = (i: number, v: number) => {
    if (!asset) return;
    const base = asset.size[i] || 1;
    const k = v / base;
    if (lock) {
      const ratio = k / (part.scale[i] || 1);
      updatePart(part.id, { scale: part.scale.map((s) => s * ratio) as Vec3 });
    } else {
      const sc = [...part.scale] as Vec3;
      sc[i] = k;
      updatePart(part.id, { scale: sc });
    }
  };
  const setParam = (key: string, v: number) => {
    if (!part.prim) return;
    const info = PRIMITIVES[part.prim.kind];
    const params = { ...part.prim.params, [key]: v };
    const autoName = part.name === info.defaultName(part.prim.params);
    updatePart(part.id, { prim: { ...part.prim, params }, ...(autoName ? { name: info.defaultName(params) } : {}) });
  };

  return (
    <div className="insp">
      <div className="insp-head">
        <input className="name-input" value={part.name} onChange={(e) => updatePart(part.id, { name: e.target.value }, false)} onFocus={() => pushHistory()} />
        <div className="sub">
          {part.prim ? PRIMITIVES[part.prim.kind].label : `${asset?.name}.${asset?.format} · ${asset?.triangles.toLocaleString('pl')} trójkątów`}
        </div>
      </div>

      {group.length > 1 && (
        <div className="note">
          <Icon name="group" size={14} /> Zespół z {group.length} części. Przesuwanie i obracanie przenosi cały zespół.
        </div>
      )}

      <Section title="Położenie">
        <div className="row3">
          {AX.map((a, i) => (
            <NumberField key={a} label={a} unit="mm" value={part.position[i]} onCommit={(v) => setPos(i, v)} />
          ))}
        </div>
        <div className="row3">
          {AX.map((a, i) => (
            <NumberField key={a} label={`∠${a}`} unit="°" value={euler[i]} step={15} onCommit={(v) => setRot(i, v)} />
          ))}
        </div>
      </Section>

      <Section title="Wymiary">
        {part.prim ? (
          <>
            {PRIMITIVES[part.prim.kind].params.map((p) => (
              <NumberField key={p.key} label={p.label} unit="mm" min={p.min} value={part.prim!.params[p.key]} onCommit={(v) => setParam(p.key, v)} />
            ))}
            <div className="dims-ro">
              Obwiednia: {stats.size.map((d) => fmt(d)).join(' × ')} mm
            </div>
          </>
        ) : (
          <>
            <div className="row3">
              {AX.map((a, i) => (
                <NumberField key={a} label={a} unit="mm" min={0.01} value={stats.size[i]} onCommit={(v) => setDim(i, v)} />
              ))}
            </div>
            <div className="row-btns">
              <button className={lock ? 'toggle on' : 'toggle'} onClick={() => setLock(!lock)} title="Zachowaj proporcje">
                <Icon name={lock ? 'lock' : 'unlock'} size={14} /> proporcje
              </button>
              <NumberField
                label="skala"
                unit="%"
                min={0.01}
                value={part.scale[0] * 100}
                onCommit={(v) => {
                  const r = v / 100 / (part.scale[0] || 1);
                  updatePart(part.id, { scale: part.scale.map((s) => s * r) as Vec3 });
                }}
              />
              <button onClick={() => updatePart(part.id, { scale: [1, 1, 1] })} title="Przywróć oryginalny rozmiar z pliku">
                1:1
              </button>
            </div>
          </>
        )}
      </Section>

      <Section title="Materiał i masa">
        <label className="field">
          <span className="lbl">Materiał</span>
          <select value={part.material} onChange={(e) => updatePart(part.id, { material: e.target.value as MaterialKey })}>
            {MATERIAL_KEYS.map((k) => (
              <option key={k} value={k}>
                {MATERIALS[k].label} ({MATERIALS[k].density} g/cm³)
              </option>
            ))}
          </select>
        </label>
        <div className="row-btns">
          <label className="field color">
            <span className="lbl">Kolor</span>
            <input
              type="color"
              value={part.color ?? MATERIALS[part.material].color}
              onChange={(e) => updatePart(part.id, { color: e.target.value }, false)}
              onFocus={() => pushHistory()}
            />
          </label>
          {part.color && <button onClick={() => updatePart(part.id, { color: null })}>kolor materiału</button>}
          {asset && (
            <label className="check">
              <input type="checkbox" checked={part.useFileColors} onChange={(e) => updatePart(part.id, { useFileColors: e.target.checked })} />
              kolory z pliku
            </label>
          )}
        </div>
        <div className="mass">
          <div>
            <span>Objętość</span>
            <b>{fmt(stats.volume / 1000, 1)} cm³</b>
          </div>
          <div>
            <span>Masa {stats.massSource === 'manual' ? '(ręcznie)' : stats.massSource === 'estimate' ? '(szacunek)' : ''}</span>
            <b>{fmt(stats.massKg, 3)} kg</b>
          </div>
        </div>
        {stats.massSource === 'estimate' && (
          <p className="warn">Siatka modelu nie jest szczelna, więc objętość jest przybliżona. Dla gotowych komponentów (silnik, sterownik, akumulator) wpisz masę z karty katalogowej.</p>
        )}
        <div className="row-btns">
          <NumberField
            label="Masa ręcznie"
            unit="kg"
            min={0}
            digits={3}
            value={part.massOverride ?? stats.massKg}
            onCommit={(v) => updatePart(part.id, { massOverride: v })}
          />
          {part.massOverride != null && <button onClick={() => updatePart(part.id, { massOverride: null })}>auto</button>}
        </div>
      </Section>

      <div className="actions">
        <button onClick={() => dropToFloor(part.id)} title="Opuść zespół na podłogę (Z=0)">
          <Icon name="floor" /> Na podłogę
        </button>
        <button onClick={() => requestView('selection')}>
          <Icon name="focus" /> Pokaż
        </button>
        <button onClick={() => duplicatePart(part.id)}>
          <Icon name="copy" /> Duplikuj
        </button>
        {group.length > 1 && (
          <button onClick={() => detachPart(part.id)}>
            <Icon name="unlink" /> Odłącz
          </button>
        )}
        <button className="danger" onClick={() => deletePart(part.id)}>
          <Icon name="trash" /> Usuń
        </button>
      </div>
    </div>
  );
}

function ConnectionInspector({ conn }: { conn: Connection }) {
  const parts = useStore((s) => s.parts);
  const upBolt = (patch: Partial<BoltParams>) => updateConnection(conn.id, { bolt: { ...conn.bolt!, ...patch } });
  const upWeld = (patch: Partial<WeldParams>) => updateConnection(conn.id, { weld: { ...conn.weld!, ...patch } });
  const b = conn.bolt;
  const w = conn.weld;
  const rec = b ? recommendedLength(b) : 0;

  return (
    <div className="insp">
      <div className="insp-head">
        <div className="title">
          <Icon name={conn.type === 'bolt' ? 'bolt' : 'weld'} size={18} />
          {conn.type === 'bolt' ? `Śruba ${b!.size}×${b!.length}` : 'Spoina'}
        </div>
        <div className="sub">Łączy: {conn.partIds.map((id) => parts[id]?.name ?? '?').join(', ')}</div>
      </div>

      {b && (
        <Section title="Śruba (ISO 4017)">
          <div className="row2">
            <label className="field">
              <span className="lbl">Rozmiar</span>
              <select
                value={b.size}
                onChange={(e) => {
                  const size = e.target.value as BoltParams['size'];
                  rememberBoltSize(size);
                  upBolt({ size, length: recommendedLength({ ...b, size }) });
                }}
              >
                {BOLT_SIZES.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label className="field">
              <span className="lbl">Długość</span>
              <select value={b.length} onChange={(e) => upBolt({ length: Number(e.target.value) })}>
                {[...new Set([...STANDARD_LENGTHS, b.length])].sort((x, y) => x - y).map((l) => (
                  <option key={l} value={l}>
                    {l} mm{l === rec ? ' ✓' : ''}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="field">
            <span className="lbl">Klasa</span>
            <select value={b.grade} onChange={(e) => upBolt({ grade: e.target.value as BoltParams['grade'] })}>
              <option value="8.8">8.8 (ocynk)</option>
              <option value="10.9">10.9</option>
              <option value="12.9">12.9</option>
              <option value="A2-70">A2-70 (nierdzewna)</option>
            </select>
          </label>
          <NumberField label="Pakiet (grubość łączona)" unit="mm" min={0.5} value={b.grip} onCommit={(v) => upBolt({ grip: v })} />
          <div className="row-btns">
            <label className="check">
              <input type="checkbox" checked={b.nut} onChange={(e) => upBolt({ nut: e.target.checked })} /> nakrętka
            </label>
            <label className="check">
              <input type="checkbox" checked={b.washers} onChange={(e) => upBolt({ washers: e.target.checked })} /> podkładki
            </label>
          </div>
          {b.length !== rec && (
            <p className="warn">
              Zalecana długość dla pakietu {fmt(b.grip)} mm: <b>{rec} mm</b>{' '}
              <button className="link" onClick={() => upBolt({ length: rec })}>ustaw</button>
            </p>
          )}
          <p className="hint">Otwór przelotowy: Ø{BOLT_SPECS[b.size].hole} mm · klucz {BOLT_SPECS[b.size].s} mm</p>
          <button onClick={() => reprobeBolt(conn.id)}>
            <Icon name="refresh" /> Przelicz pakiet z modelu
          </button>
        </Section>
      )}

      {w && (
        <Section title="Spoina">
          <label className="field">
            <span className="lbl">Rodzaj</span>
            <select value={w.kind} onChange={(e) => upWeld({ kind: e.target.value as WeldParams['kind'] })}>
              <option value="fillet">Pachwinowa (liniowa)</option>
              <option value="butt">Czołowa (liniowa)</option>
              <option value="circular">Obwodowa (dookoła rury)</option>
            </select>
          </label>
          <NumberField label="Grubość a" unit="mm" min={1} value={w.a} onCommit={(v) => upWeld({ a: v })} />
          {w.kind === 'circular' ? (
            <NumberField label="Średnica obwodu" unit="mm" min={1} value={w.diameter} onCommit={(v) => upWeld({ diameter: v })} />
          ) : (
            <NumberField label="Długość" unit="mm" min={1} value={w.length} onCommit={(v) => upWeld({ length: v })} />
          )}
          <label className="field">
            <span className="lbl">Metoda</span>
            <select value={w.process} onChange={(e) => upWeld({ process: e.target.value as WeldParams['process'] })}>
              <option>MIG</option>
              <option>MAG</option>
              <option>TIG</option>
            </select>
          </label>
          <p className="hint">Długość spoiny: {fmt(w.kind === 'circular' ? Math.PI * w.diameter : w.length)} mm</p>
        </Section>
      )}

      <div className="actions">
        <button className="danger" onClick={() => deleteConnection(conn.id)}>
          <Icon name="trash" /> Usuń połączenie
        </button>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="insp-sec">
      <h4>{title}</h4>
      {children}
    </section>
  );
}
