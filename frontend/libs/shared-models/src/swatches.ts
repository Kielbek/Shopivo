/**
 * Swatches of variant values shown as colour circles in the shop, shared by the panel (suggestions, defaults) and the
 * storefront (values saved without their own colour). Natural, product-like shades rather than screen primaries.
 */
export type SwatchGroup = 'color' | 'shade' | 'finish' | 'metal';

export const SWATCHES: Record<SwatchGroup, Record<string, string>> = {
  /** Clothing, accessories, home and electronics colours. */
  color: {
    'Czarny': '#1c1c1c', 'Grafitowy': '#3d3f42', 'Szary': '#8d8d8a', 'Jasnoszary': '#cfcfcb', 'Szary melanż': '#b3b2ad',
    'Biały': '#f7f6f2', 'Ecru': '#ece4d2', 'Kremowy': '#f1e8d2', 'Beżowy': '#d8c5a5', 'Piaskowy': '#c6ad86',
    'Camel': '#b4835a', 'Karmelowy': '#a2683b', 'Brązowy': '#6a4a33', 'Czekoladowy': '#4a3428',
    'Khaki': '#8e8a5e', 'Oliwkowy': '#6a6a3c', 'Szałwiowy': '#9cad8b', 'Miętowy': '#b7dccd', 'Zielony': '#3e7a4f',
    'Butelkowa zieleń': '#1f4b3a', 'Turkusowy': '#2b9a8e', 'Błękitny': '#a9c9df', 'Niebieski': '#3a6ea3', 'Granatowy': '#1f2a44',
    'Lawendowy': '#c1b5da', 'Liliowy': '#b39fc6', 'Fioletowy': '#5d3b79', 'Pudrowy róż': '#e7c6c0', 'Różowy': '#e3a5b5',
    'Fuksja': '#b3336b', 'Koralowy': '#df6e5b', 'Czerwony': '#b3261e', 'Wiśniowy': '#8c1f33', 'Bordowy': '#6b1f2a',
    'Pomarańczowy': '#de7a3a', 'Rdzawy': '#a3482b', 'Musztardowy': '#c8992f', 'Żółty': '#e8c468',
    'Srebrny': '#c3c4c6', 'Złoty': '#c8a14b', 'Miedziany': '#ae6b3f',
  },
  /** Make-up and skin-tone shades (foundations, concealers, powders). */
  shade: {
    'Porcelanowy': '#f3dccb', 'Bardzo jasny': '#eed2bd', 'Jasny': '#e5c1a4', 'Jasnobeżowy': '#dcb495', 'Naturalny': '#d4a786',
    'Beżowy': '#c99a77', 'Ciepły beż': '#c18e63', 'Średni': '#b68462', 'Złocisty': '#b9804f', 'Opalony': '#a26f4b',
    'Karmelowy': '#93603d', 'Ciemny': '#7b5036', 'Bardzo ciemny': '#5a3826',
  },
  /** Furniture and interior finishes. */
  finish: {
    'Dąb naturalny': '#c39a6b', 'Dąb sonoma': '#c9a87f', 'Dąb bielony': '#ddd0bc', 'Dąb dymiony': '#7b5e45', 'Buk': '#d0a679',
    'Jesion': '#d7c29f', 'Sosna': '#dbb583', 'Orzech': '#6d4b33', 'Wenge': '#3e2b22', 'Biały mat': '#f1f0ec',
    'Biały połysk': '#fbfbfa', 'Kaszmir': '#d6cbbd', 'Szary mat': '#8d8d8a', 'Antracyt': '#383d41', 'Czarny mat': '#2a2a2a',
    'Beton': '#a6a29c', 'Marmur': '#e6e3dd',
  },
  /** Jewellery and hardware metals. */
  metal: {
    'Złoto': '#c8a14b', 'Żółte złoto': '#cfa94e', 'Różowe złoto': '#c98f7b', 'Białe złoto': '#dcdcd6', 'Srebro': '#c3c4c6',
    'Stal': '#9da2a7', 'Mosiądz': '#b3953f', 'Miedź': '#ae6b3f', 'Czarny chrom': '#2f3134',
  },
};

/** Option names shown as colour circles by default, with the palette they use. */
const OPTION_GROUPS: Record<string, SwatchGroup> = {
  'kolor': 'color', 'kolory': 'color', 'barwa': 'color', 'kolor ramy': 'color', 'kolor obudowy': 'color', 'kolor oprawek': 'color',
  'kolor tkaniny': 'color', 'kolor obicia': 'color', 'color': 'color', 'colour': 'color',
  'odcień': 'shade', 'odcien': 'shade',
  'wykończenie': 'finish', 'kolor frontu': 'finish', 'kolor drewna': 'finish',
  'kolor metalu': 'metal',
};

/** The palette of an option shown as colours, by its name; null = shown as buttons by default. */
export function swatchGroupOf(optionName: string): SwatchGroup | null {
  return OPTION_GROUPS[optionName.trim().toLowerCase()] ?? null;
}

/** The colour of a value: from the option's palette first, then any palette; null when the name is unknown. */
export function swatchFor(value: string, optionName = ''): string | null {
  const v = value.trim().toLowerCase();
  const find = (g: SwatchGroup) => Object.entries(SWATCHES[g]).find(([k]) => k.toLowerCase() === v)?.[1] ?? null;
  const own = swatchGroupOf(optionName);
  if (own) {
    const hit = find(own);
    if (hit) return hit;
  }
  for (const g of Object.keys(SWATCHES) as SwatchGroup[]) {
    const hit = find(g);
    if (hit) return hit;
  }
  return null;
}
