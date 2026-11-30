const P: Record<string, string> = {
  logo: 'M4 17l8 4 8-4V7l-8-4-8 4zM4 7l8 4 8-4M12 11v10',
  file: 'M6 3h8l4 4v14H6zM14 3v4h4',
  import: 'M12 3v12M7 10l5 5 5-5M4 19h16',
  tube: 'M7 5a3 7 0 1 0 0 14h10a3 7 0 1 0 0-14zM17 5a3 7 0 0 0 0 14',
  chevron: 'M6 9l6 6 6-6',
  cursor: 'M5 3l14 8-6 1.5L10 19z',
  mate: 'M3 14h8v6H3zM13 4h8v6h-8zM7 14v-3a4 4 0 0 1 4-4h2',
  weld: 'M4 20l7-7M14 4l6 6-4 4-6-6zM9 15l-2 2M17 18a1 1 0 1 0 2 0 1 1 0 1 0-2 0',
  bolt: 'M8 3h8l2 3-2 3H8L6 6zM10 9v12M14 9v12M10 13h4M10 17h4',
  ruler: 'M3 17L17 3l4 4L7 21zM7 13l2 2M10 10l2 2M13 7l2 2',
  move: 'M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3',
  rotate: 'M20 12a8 8 0 1 1-2.3-5.6M20 4v5h-5',
  magnet: 'M6 4v8a6 6 0 0 0 12 0V4h-4v8a2 2 0 0 1-4 0V4zM6 8h4M14 8h4',
  grid: 'M4 4h16v16H4zM4 10h16M4 15h16M10 4v16M15 4v16',
  angle: 'M4 20h16M4 20L16 6M10 20a6 6 0 0 0-1.8-4.3',
  undo: 'M9 14L4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3',
  redo: 'M15 14l5-5-5-5M20 9H9a5 5 0 0 0 0 10h3',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6',
  eyeOff: 'M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6 0 10 7 10 7a17 17 0 0 1-3 3.6M6.6 6.6C3.8 8.4 2 12 2 12s4 7 10 7a9.7 9.7 0 0 0 5.4-1.6',
  list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  copy: 'M8 8h12v12H8zM4 16V4h12',
  floor: 'M12 3v11M8 10l4 4 4-4M3 19h18',
  unlink: 'M10 14l-2 2a3 3 0 0 1-4-4l2-2M14 10l2-2a3 3 0 0 1 4 4l-2 2M4 4l16 16',
  lock: 'M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3',
  unlock: 'M6 11h12v9H6zM8 11V8a4 4 0 0 1 7.5-2',
  x: 'M6 6l12 12M18 6L6 18',
  cube: 'M4 7l8-4 8 4v10l-8 4-8-4zM4 7l8 4 8-4M12 11v10',
  group: 'M3 7h8v8H3zM13 9h8v8h-8zM11 11h2',
  refresh: 'M20 11a8 8 0 0 0-14.9-3M4 4v4h4M4 13a8 8 0 0 0 14.9 3M20 20v-4h-4',
  focus: 'M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6',
};

export function Icon({ name, size = 16 }: { name: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={P[name] ?? P.cube} />
    </svg>
  );
}
