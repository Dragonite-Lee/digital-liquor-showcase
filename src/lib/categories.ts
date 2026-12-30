import { t } from '@/i18n';

export const CATEGORIES = [
  { id: 'whisky', label: t.categories.whisky },
  { id: 'wine', label: t.categories.wine },
  { id: 'champagne', label: t.categories.champagne },
  { id: 'tequila', label: t.categories.tequila },
  { id: 'beer', label: t.categories.beer },
  { id: 'sake', label: t.categories.sake },
  { id: 'soju', label: t.categories.soju },
  { id: 'makgeolli', label: t.categories.makgeolli },
  { id: 'gin', label: t.categories.gin },
  { id: 'rum', label: t.categories.rum },
  { id: 'vodka', label: t.categories.vodka },
  { id: 'brandy', label: t.categories.brandy },
  { id: 'liqueur', label: t.categories.liqueur },
  { id: 'etc', label: t.categories.etc },
] as const;

export type CategoryId = (typeof CATEGORIES)[number]['id'];

const labels = Object.fromEntries(CATEGORIES.map((c) => [c.id, c.label])) as Record<CategoryId, string>;

export const categoryLabel = (id: CategoryId) => labels[id] ?? t.categories.etc;

export const isCategory = (value: unknown): value is CategoryId =>
  typeof value === 'string' && value in labels;
