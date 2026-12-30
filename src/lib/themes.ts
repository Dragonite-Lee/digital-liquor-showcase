import { t } from '@/i18n';

export type ThemeId = 'watercolor' | 'monet' | 'vangogh' | 'crayon';

export type Theme = {
  id: ThemeId;
  label: string;
  /** 고를 때 보여 주는 한 줄 */
  blurb: string;
  /** require()로 불러온 미리보기 이미지 */
  preview: number;
};

// 테마는 모두 열려 있다. 그림 한 장마다 테마 크레딧 1개 (lib/credits.ts).

export const THEMES: Theme[] = [
  {
    id: 'watercolor',
    label: t.theme.names.watercolor,
    blurb: t.theme.blurbs.watercolor,
    preview: require('../../assets/themes/watercolor.jpg'),
  },
  {
    id: 'monet',
    label: t.theme.names.monet,
    blurb: t.theme.blurbs.monet,
    preview: require('../../assets/themes/monet.jpg'),
  },
  {
    id: 'vangogh',
    label: t.theme.names.vangogh,
    blurb: t.theme.blurbs.vangogh,
    preview: require('../../assets/themes/vangogh.jpg'),
  },
  {
    id: 'crayon',
    label: t.theme.names.crayon,
    blurb: t.theme.blurbs.crayon,
    preview: require('../../assets/themes/crayon.jpg'),
  },
];


export const themeOf = (id: ThemeId | undefined) => THEMES.find((t) => t.id === id) ?? THEMES[0];
