import { StoreIndustry } from '@shopivo/shared-models';

/** Panel-side description of each template: who it suits and what makes it different (codes come from the API). */
export interface ThemeMeta {
  industries: StoreIndustry[];
  style: ThemeStyle;
  summary?: string;
  features: string[];
}

export type ThemeStyle = 'minimal' | 'elegant' | 'colorful' | 'technical' | 'natural';

export const STYLE_LABELS: Record<ThemeStyle, string> = {
  minimal: 'Minimalistyczny', elegant: 'Elegancki', colorful: 'Kolorowy', technical: 'Techniczny', natural: 'Naturalny',
};

export const THEME_META: Record<string, ThemeMeta> = {
  BAWILOO: { summary: 'Zabawki na złotym tle, obrazkowe kategorie i duże banery promocji.',
    industries: ['TOYS', 'KIDS', 'GIFTS', 'HOBBY'], style: 'colorful',
    features: ['Jasny, złoty wygląd i 16 przykładowych zabawek', 'Kategorie ze zdjęciami bez tła i slider promocji', 'Ilustrowane ikony korzyści'] },
  VELMIRA: { summary: 'Kosmetyki w odcieniach szałwii, zestawy produktów i rytuały pielęgnacyjne.',
    industries: ['COSMETICS', 'PERFUMES', 'MEDICAL', 'ECO'], style: 'natural',
    features: ['Duży slider z bocznym kafelkiem', 'Karuzela produktów z zakładkami i rytuały krok po kroku', 'Pytania i odpowiedzi, wyróżniony zestaw z ceną'] },
  LUNEA: { summary: 'Bielizna i odzież domowa.',
    industries: ['FASHION'], style: 'minimal',
    features: ['Menu kategorii', 'Galeria produktu', 'Karty produktów z wariantami'] },
  MAISON: { summary: 'Klasyczne kolekcje odzieży.',
    industries: ['FASHION'], style: 'minimal',
    features: ['Baner panoramiczny', 'Menu kategorii', 'Karty produktów z wariantami'] },
  VERRA: { summary: 'Odzież sportowa i kolekcje treningowe.',
    industries: ['SPORTS', 'FASHION'], style: 'minimal',
    features: ['Baner panoramiczny', 'Karuzela produktów', 'Karty produktów z wariantami'] },
  RYTM: { summary: 'Suplementy i odżywki sportowe.',
    industries: ['SPORTS', 'FOOD'], style: 'technical',
    features: ['Baner sportowy', 'Wyróżnione produkty', 'Karty produktów z wariantami'] },
  BABEL: { summary: 'Sklep z napojami w owocowych kolorach.',
    industries: ['FOOD', 'GROCERY'], style: 'colorful',
    features: ['Falisty baner', 'Kolekcja smaków', 'Karty produktów z wariantami'] },
  FALA: { summary: 'Palarnia kawy w stylu retro z falistym banerem.',
    industries: ['FOOD', 'GROCERY'], style: 'colorful',
    features: ['Baner z dwoma przyciskami', 'Zdjęcia kolekcji', 'Karty produktów z wariantami'] },
  VOLTO: { summary: 'Sprzęt i akcesoria na jasnym tle z niebieskimi akcentami.',
    industries: ['ELECTRONICS', 'COMPUTERS'], style: 'technical',
    features: ['Baner produktowy', 'Kategorie ze zdjęciami', 'Nowości, bestsellery i promocje'] },
  AUTOMOTO: { summary: 'Wyszukiwarka części, przejrzyste kategorie i widoczna dostępność produktów.',
    industries: ['AUTOMOTIVE'], style: 'technical',
    features: ['Wyszukiwarka i kategorie części na stronie głównej', 'Czytelne karty produktów z ceną i dostępnością', 'Responsywny koszyk i proces zakupu'] },
  DISTRICTSTUDIO: { summary: 'Modowa siatka zdjęć, kompaktowe menu i odliczanie do premiery kolekcji.',
    industries: ['FASHION', 'FOOTWEAR'], style: 'minimal',
    features: ['Siatka 4/3/2 z widocznymi nazwami i cenami', 'Edytowalna kampania i zakładki kolekcji', 'Centralne menu, kompaktowy koszyk i dolne skróty na telefonie'] },
  LULLORA: { summary: 'Pastelowe banery, wyróżnione kolekcje i katalog artykułów dziecięcych.',
    industries: ['KIDS', 'TOYS', 'COSMETICS', 'GIFTS'], style: 'colorful',
    features: ['Zdjęcie z wycięciami i kafelki pod banerem', 'Katalog z filtrem kategorii na stronie głównej', 'Osobne, spójne widoki koszyka, konta i zamówienia'] },
  NORDIVO: { summary: 'Aranżacje wnętrz z cenami mebli i gotowymi zestawami do kupienia.',
    industries: ['FURNITURE', 'HOME', 'GARDEN', 'HANDMADE'], style: 'minimal',
    features: ['Zdjęcie aranżacji z cenami produktów (przeciągasz je w edytorze)', 'Karuzela nowości i katalog z filtrem kategorii', 'Slider zestawów, którego tło dopasowuje się do zdjęcia'] },
};

export function metaOf(code: string): ThemeMeta {
  return THEME_META[code] ?? { industries: [], style: 'minimal', features: [] };
}

export function radiusOf(key: string | undefined, scale = 1): string {
  return key === 'none' ? '0' : key === 'round' ? `${14 * scale}px` : `${6 * scale}px`;
}

/** Text colour with better contrast on the given background (mirrors the storefront). */
export function onColor(hex: string | undefined): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex ?? '');
  if (!m) return '#fff';
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return 1.05 / (l + 0.05) >= (l + 0.05) / 0.05 ? '#fff' : '#111';
}

/** Screenshot of a v2 template's demo for the gallery (tpl:<code>/preview and /preview-phone), when the template has one. */
export function templatePreview(list: { ref: string; urls: Record<string, string> }[] | undefined, code: string, phone = false): string | null {
  const ref = `tpl:${code.toLowerCase()}/preview${phone ? '-phone' : ''}`;
  return (list ?? []).find((i) => i.ref === ref)?.urls['w400'] ?? null;
}

/** Gallery screenshots are not images to put into a store. */
export function isPreview(ref: string): boolean {
  return /\/preview(-phone)?$/.test(ref);
}

function luminance(hex: string): number {
  const m = /^#([0-9a-f]{6})$/i.exec(hex ?? '');
  if (!m) return 1;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio of two colours. */
export function contrast(a: string, b: string): number {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}
