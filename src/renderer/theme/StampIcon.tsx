const paths = {
  select: 'M5 3l14 9-6.5 1.5-3.4 6.7z',
  hand: 'M8 12V6a1.5 1.5 0 013 0v5-7a1.5 1.5 0 013 0v7-5a1.5 1.5 0 013 0v6-3a1.5 1.5 0 013 0v6a6 6 0 01-6 6h-2c-2 0-3-1-4-2l-4-4a1.5 1.5 0 012-2l2 2',
  note: 'M6.5 4h11A2.5 2.5 0 0120 6.5V14l-6 6H6.5A2.5 2.5 0 014 17.5v-11A2.5 2.5 0 016.5 4z M14 20v-4a2 2 0 012-2h4 M8 9h8 M8 13h2',
  rectangle: 'M6.5 6h11A2.5 2.5 0 0120 8.5v7a2.5 2.5 0 01-2.5 2.5h-11A2.5 2.5 0 014 15.5v-7A2.5 2.5 0 016.5 6z',
  ellipse: 'M20 12a8 6 0 11-16 0 8 6 0 1116 0z',
  connector: 'M5 19L19 5 M11 5h8v8',
  kanban: 'M6 5h12a2 2 0 012 2v10a2 2 0 01-2 2H6a2 2 0 01-2-2V7a2 2 0 012-2z M9.5 5v14 M14.5 5v14',
  frame: 'M9 4H6a2 2 0 00-2 2v3 M15 4h3a2 2 0 012 2v3 M20 15v3a2 2 0 01-2 2h-3 M9 20H6a2 2 0 01-2-2v-3',
  image: 'M6 4h12a2 2 0 012 2v12a2 2 0 01-2 2H6a2 2 0 01-2-2V6a2 2 0 012-2z M4 17l5-5 4 4 3-3 4 4 M16 8h.01',
  pen: 'M4 20l1-5L16 4a1.4 1.4 0 012 0l2 2a1.4 1.4 0 010 2L9 19z M13 7l4 4',
  document: 'M8 3h5l5 5v11a2 2 0 01-2 2H8a2 2 0 01-2-2V5a2 2 0 012-2z M13 3v5h5 M10 13h4 M10 17h4',
  more: 'M5 12h.01 M12 12h.01 M19 12h.01',
  grip: 'M9 6h.01 M15 6h.01 M9 12h.01 M15 12h.01 M9 18h.01 M15 18h.01',
  sun: 'M12 16a4 4 0 100-8 4 4 0 000 8z M12 2v2 M12 20v2 M4.93 4.93l1.41 1.41 M17.66 17.66l1.41 1.41 M2 12h2 M20 12h2 M6.34 17.66l-1.41 1.41 M19.07 4.93l-1.41 1.41',
  moon: 'M20.35 14.35A8.5 8.5 0 019.65 3.65a8.5 8.5 0 1010.7 10.7z',
  text: 'M5 6h14 M12 6v13 M9 19h6',
  'align-left': 'M4 6h16 M4 12h10 M4 18h14',
  'align-center': 'M4 6h16 M7 12h10 M5 18h14',
  'align-right': 'M4 6h16 M10 12h10 M6 18h14',
  'layer-back': 'M12 4v12 M7 11l5 5 5-5 M5 20h14',
  'layer-backward': 'M12 5v14 M7 14l5 5 5-5',
  'layer-forward': 'M12 19V5 M7 10l5-5 5 5',
  'layer-front': 'M12 20V8 M7 13l5-5 5 5 M5 4h14',
  undo: 'M9 14L4 9l5-5 M4 9h10.5a5.5 5.5 0 010 11H11',
  redo: 'M15 14l5-5-5-5 M20 9H9.5a5.5 5.5 0 000 11H13',
  duplicate: 'M9 9h10a2 2 0 012 2v8a2 2 0 01-2 2H9a2 2 0 01-2-2v-8a2 2 0 012-2z M5 15H4a2 2 0 01-2-2V5a2 2 0 012-2h10a2 2 0 012 2v1',
  trash: 'M4 7h16 M9 7V4a1 1 0 011-1h4a1 1 0 011 1v3 M6 7l1 12a2 2 0 002 2h6a2 2 0 002-2l1-12 M10 11v6 M14 11v6',
  minus: 'M6 12h12',
  fit: 'M4 9V6a2 2 0 012-2h3 M15 4h3a2 2 0 012 2v3 M20 15v3a2 2 0 01-2 2h-3 M9 20H6a2 2 0 01-2-2v-3 M12 9v6 M9 12h6',
  help: 'M9.5 9a2.5 2.5 0 015 0c0 1.5-2.5 2-2.5 4 M12 17h.01',
}

export type StampName = keyof typeof paths | 'close' | 'plus'

export function StampIcon({ name, size = 18 }: { name: StampName; size?: number }) {
  const spritePath = name === 'close' ? 'M9.5 9.5l13 13M22.5 9.5l-13 13' : 'M16 7.5v17M7.5 16h17'
  const fromSprite = name === 'close' || name === 'plus'
  return <svg className="stamp-icon" viewBox={fromSprite ? '0 0 32 32' : '0 0 24 24'} width={size} height={size}
    aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
    {name === 'close' || name === 'plus'
      ? <path d={spritePath} strokeWidth="5.8" />
      : <path d={paths[name]} strokeWidth={name === 'more' || name === 'grip' ? 3.6 : 2.2} />}
  </svg>
}
