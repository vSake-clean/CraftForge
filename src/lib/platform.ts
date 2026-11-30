/** Warstwa platformy: Electron (preload) albo przeglądarka (tryb deweloperski npm run dev:web). */

export interface OpenedFile {
  name: string;
  path?: string;
  data: Uint8Array;
}

interface Bridge {
  openModels(): Promise<OpenedFile[]>;
  openProject(): Promise<{ name: string; path: string; text: string } | null>;
  saveFile(o: {
    path?: string | null;
    defaultName: string;
    filterName: string;
    extensions: string[];
    data: Uint8Array | string;
  }): Promise<{ path: string; name: string } | null>;
  setDirty(v: boolean): void;
}

declare global {
  interface Window {
    craftforge?: Bridge;
  }
}

export const isDesktop = () => !!window.craftforge;

function pickFiles(accept: string, multiple: boolean): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.multiple = multiple;
    input.onchange = () => resolve([...(input.files ?? [])]);
    input.click();
  });
}

export async function openModels(): Promise<OpenedFile[]> {
  if (window.craftforge) return window.craftforge.openModels();
  const files = await pickFiles('.stl,.obj,.glb,.gltf,.step,.stp,.iges,.igs', true);
  return Promise.all(files.map(async (f) => ({ name: f.name, data: new Uint8Array(await f.arrayBuffer()) })));
}

export async function openProject() {
  if (window.craftforge) return window.craftforge.openProject();
  const [f] = await pickFiles('.cforge,.json', false);
  return f ? { name: f.name, path: '', text: await f.text() } : null;
}

export async function saveFile(o: {
  path?: string | null;
  defaultName: string;
  filterName: string;
  extensions: string[];
  data: Uint8Array | string;
}) {
  if (window.craftforge) return window.craftforge.saveFile(o);
  const blob = new Blob([o.data as BlobPart]);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = o.defaultName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  return { path: '', name: o.defaultName };
}
