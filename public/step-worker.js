// Worker: wczytuje STEP/IGES przez OpenCascade (WASM), żeby nie blokować interfejsu.
importScripts('occt/occt-import-js.js');

let occtPromise = null;

onmessage = async (ev) => {
  const { id, format, buffer } = ev.data;
  try {
    occtPromise ??= occtimportjs({ locateFile: (p) => 'occt/' + p });
    const occt = await occtPromise;
    const params = { linearUnit: 'millimeter', linearDeflectionType: 'bounding_box_ratio', linearDeflection: 0.001, angularDeflection: 0.5 };
    const result = format === 'iges' ? occt.ReadIgesFile(buffer, params) : occt.ReadStepFile(buffer, params);
    if (!result.success) throw new Error('Nie udało się odczytać pliku ' + format.toUpperCase());
    const meshes = result.meshes.map((m) => {
      const pos = new Float32Array(m.attributes.position.array);
      const idx = new Uint32Array(m.index.array);
      return { name: m.name || '', color: m.color || null, positions: pos, indices: idx };
    });
    postMessage({ id, ok: true, meshes }, meshes.flatMap((m) => [m.positions.buffer, m.indices.buffer]));
  } catch (err) {
    postMessage({ id, ok: false, error: String(err && err.message ? err.message : err) });
  }
};
