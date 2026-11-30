// Scenariusz testu dymnego (wykonywany w procesie głównym, steruje rendererem przez executeJavaScript).
const fs = require('node:fs');
const path = require('node:path');

/** Binarny STL prostopadłościanu (12 trójkątów). */
function boxStl(x, y, z) {
  const v = [[0,0,0],[x,0,0],[x,y,0],[0,y,0],[0,0,z],[x,0,z],[x,y,z],[0,y,z]];
  const f = [[0,2,1],[0,3,2],[4,5,6],[4,6,7],[0,1,5],[0,5,4],[1,2,6],[1,6,5],[2,3,7],[2,7,6],[3,0,4],[3,4,7]];
  const buf = Buffer.alloc(84 + f.length * 50);
  buf.writeUInt32LE(f.length, 80);
  f.forEach((t, i) => t.forEach((vi, k) => v[vi].forEach((c, j) => buf.writeFloatLE(c, 84 + i * 50 + 12 + k * 12 + j * 4))));
  return buf;
}

module.exports = async ({ js, shot, sleep, win }) => {
  const fx = (n) => fs.readFileSync(path.join(__dirname, '..', 'tests', 'fixtures', n)).toString('base64');
  const files = JSON.stringify([
    { name: 'block.step', b64: fx('block.step') },
    { name: 'plate.step', b64: fx('plate.step') },
    { name: 'box.stl', b64: boxStl(99, 86, 33).toString('base64') },
  ]);
  const log = (...a) => console.log('  ·', ...a);
  const R = (code) => js(`(async () => { const { store, actions, project, bom, exporters } = window.__cf; const S = store.getState; ${code} })()`);

  // 1. Import STEP + STL
  await R(`
    const files = ${files}.map(f => ({ name: f.name, data: Uint8Array.from(atob(f.b64), c => c.charCodeAt(0)) }));
    await actions.importFiles(files);
  `);
  log('busy after import', await R(`return S().busy`));
  log('pending import', await R(`return JSON.stringify(actions.useImport.getState().items.map(i => [i.name, i.format, i.rawSize.map(Math.round)]))`));
  await shot('02-import-dialog');
  await R(`actions.confirmImport()`);
  await sleep(800);
  log('assets', await R(`return JSON.stringify(Object.values(S().assets).map(a => [a.name, a.size.map(Math.round), Math.round(a.volume), a.closed, a.triangles]))`));
  await shot('03-imported');

  // 2. Dopasowanie: klocek na płytę, druga płyta pod pierwszą
  const ids = await R(`return S().partOrder`);
  const [block, plate] = ids;
  await R(`
    const b = S().parts['${block}'], p = S().parts['${plate}'];
    store.setTool('mate');
    actions.handlePick({ partId: b.id, point: [b.position[0], b.position[1], b.position[2] - 50], normal: [0, 0, -1] });
    actions.handlePick({ partId: p.id, point: [p.position[0] - 80, p.position[1], p.position[2] + 4], normal: [0, 0, 1] });
  `);
  log('block after mate', await R(`return JSON.stringify(S().parts['${block}'].position.map(v => +v.toFixed(2)))`), 'plate', await R(`return JSON.stringify(S().parts['${plate}'].position)`));
  const plate2 = await R(`return store.duplicatePart('${plate}')`);
  await R(`
    const p = S().parts['${plate}'], q = S().parts['${plate2}'];
    store.setTool('mate');
    actions.handlePick({ partId: q.id, point: [q.position[0], q.position[1], q.position[2] + 4], normal: [0, 0, 1] });
    actions.handlePick({ partId: p.id, point: [p.position[0], p.position[1], p.position[2] - 4], normal: [0, 0, -1] });
  `);
  log('plate2 after mate', await R(`return JSON.stringify(S().parts['${plate2}'].position.map(v => +v.toFixed(2)))`));

  // 3. Spaw klocek–płyta
  await R(`
    const b = S().parts['${block}'], p = S().parts['${plate}'];
    store.setTool('weld');
    actions.handlePick({ partId: b.id, point: [b.position[0] + 50, b.position[1], b.position[2] - 20], normal: [1, 0, 0] });
    actions.handlePick({ partId: p.id, point: [b.position[0] + 50, b.position[1], p.position[2] + 4], normal: [0, 0, 1] });
  `);

  // 4. Śruba przez obie płyty (prawdziwy raycasting)
  await R(`store.requestView('fit')`);
  await sleep(800);
  await R(`
    const p = S().parts['${plate}'];
    store.setTool('bolt');
    actions.handlePick({ partId: p.id, point: [p.position[0] + 110, p.position[1], p.position[2] + 4], normal: [0, 0, 1] });
    store.setTool('select');
  `);
  log('connections', await R(`return JSON.stringify(Object.values(S().connections).map(c => [c.type, c.partIds.length, c.bolt ? [c.bolt.size, c.bolt.length, c.bolt.grip] : [c.weld.kind, c.weld.length]]))`));
  log('group of plate2', await R(`return store.rigidGroup('${plate2}').length`));

  // 5. Przesunięcie zespołu: przesuwamy płytę → klocek i płyta 2 jadą razem
  const before = await R(`return JSON.stringify([S().parts['${block}'].position, S().parts['${plate2}'].position])`);
  await R(`const p = S().parts['${plate}']; store.pushHistory(); store.setPartTransform(p.id, [p.position[0], p.position[1] + 200, p.position[2]], p.quaternion)`);
  log('group move', before, '->', await R(`return JSON.stringify([S().parts['${block}'].position, S().parts['${plate2}'].position].map(a => a.map(v => +v.toFixed(1))))`));
  await R(`store.undo()`);
  log('after undo', await R(`return JSON.stringify(S().parts['${block}'].position.map(v => +v.toFixed(1)))`));

  // 6. Profil rurowy + zmiana wymiarów + skalowanie modelu do mm
  await R(`actions.addPrimitive('tube'); const id = S().selectedId; store.updatePart(id, { prim: { kind: 'tube', params: { d: 42, t: 2.5, l: 650 } } });`);
  const stl = ids[2];
  await R(`store.updatePart('${stl}', { scale: [2, 2, 2], material: 'pla' })`);
  await R(`store.select('${block}'); store.requestView('fit')`);
  await sleep(600);
  await shot('04-assembly');

  // 7. Spoina obwodowa: rura przyspawana końcem do płyty
  log('tube weld', await R(`
    const t = S().parts[S().partOrder[4]], p = S().parts['${plate}'];
    store.setTool('weld');
    actions.handlePick({ partId: t.id, point: [t.position[0], t.position[1] + 10, t.position[2] - 325], normal: [0, 0, -1] });
    actions.handlePick({ partId: p.id, point: [p.position[0], p.position[1], p.position[2] + 4], normal: [0, 0, 1] });
    store.setTool('select');
    const c = Object.values(S().connections).at(-1);
    const info = [Object.keys(S().connections).length, t.name, t.position, t.prim, c.partIds.map(id => S().parts[id].name)];
    store.undo();
    return JSON.stringify([c.weld.kind, +c.weld.diameter.toFixed(1), info]);
  `));
  // Eksporty
  log('exports', await R(`
    const sc = exporters.buildExportScene(S());
    const stl = exporters.exportSTL(sc), obj = exporters.exportOBJ(sc), glb = await exporters.exportGLB(exporters.buildExportScene(S()));
    return JSON.stringify({ stlTriangles: new DataView(stl.buffer, stl.byteOffset).getUint32(80, true), objKB: Math.round(obj.length / 1024), glbKB: Math.round(glb.byteLength / 1024), glbMagic: String.fromCharCode(...glb.slice(0, 4)) });
  `));
  // 8. BOM + zapis/odczyt projektu
  await R(`store.setState({ bomOpen: true }); store.select('${plate}')`);
  await shot('05-bom');
  const bomTxt = await R(`const b = bom.computeBom(S()); return JSON.stringify({ total: +b.totalKg.toFixed(3), rows: b.rows.map(r => [r.name, r.qty, r.unit, +r.totalMassKg.toFixed(3)]) })`);
  log('bom', bomTxt);
  log('roundtrip', await R(`
    const txt = project.serializeProject(S(), 'Test');
    const { doc } = project.parseProject(txt);
    return JSON.stringify({ kb: Math.round(txt.length / 1024), parts: doc.partOrder.length, conns: Object.keys(doc.connections).length, assets: Object.keys(doc.assets).length });
  `));
  // 9. Narzędzie śruby: podgląd podpowiedzi
  await R(`store.select('${block}'); store.setTool('bolt')`);
  await shot('06-bolt-tool');
  // Widok z bliska na połączenia
  await R(`store.setTool('select'); store.select('${plate}'); store.requestView('selection')`);
  await shot('07-closeup');
  // Prawdziwe kliknięcie myszą w klocek (lewa ściana na zbliżeniu)
  await R(`store.select(null)`);
  await sleep(300);
  const click = async (x, y) => {
    win.webContents.sendInputEvent({ type: 'mouseMove', x, y });
    win.webContents.sendInputEvent({ type: 'mouseDown', x, y, button: 'left', clickCount: 1 });
    await sleep(60);
    win.webContents.sendInputEvent({ type: 'mouseUp', x, y, button: 'left', clickCount: 1 });
    await sleep(400);
  };
  win.focus(); win.webContents.focus();
  await click(590, 300);
  log('click on block ->', await R(`const id = S().selectedId; return id ? S().parts[id].name : null`));
  await click(700, 200);
  log('click on empty ->', await R(`return S().selectedId`));
  // Narzędzie pomiaru kliknięciami
  await R(`store.setTool('measure')`);
  await click(590, 300);
  await click(780, 425);
  log('measures', await R(`return JSON.stringify(S().measures.map(m => Math.hypot(m.a[0]-m.b[0], m.a[1]-m.b[1], m.a[2]-m.b[2]).toFixed(1)))`));
  await R(`store.setTool('select')`);
  await shot('08-measure');
  win.setSize(1366, 768);
  await sleep(500);
  await shot('09-1366');
};
