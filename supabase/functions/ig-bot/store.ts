// ig_posts·ig_settings 읽고 쓰기. 테스트에서는 같은 모양의 메모리 저장소로 바꾼다.
import type { Admin } from '../_shared/admin.ts';
import type { Drink, Theme } from './writer.ts';

export type Status = 'photo' | 'comment' | 'composing' | 'review' | 'approved' | 'publishing' | 'posted' | 'failed' | 'dropped';
export const ACTIVE: Status[] = ['photo', 'comment', 'composing', 'review'];

export type Post = {
  id: string;
  status: Status;
  drink: Drink;
  theme: Theme;
  photo_file_id: string | null;
  art_path: string | null;
  her_comment: string | null;
  his_comment: string | null;
  her_tasted: boolean | null;
  his_tasted: boolean | null;
  her_prompt: number | null;
  his_prompt: number | null;
  name_prompt: number | null;
  caption_prompt: number | null;
  caption: string | null;
  slides: string[] | null;
  media_id: string | null;
  error: string | null;
  approved_at: string | null;
  posted_at: string | null;
  created_at: string;
  updated_at: string;
};
export type Settings = { chat_id: number | null; her_id: number | null; his_id: number | null };

export interface Store {
  settings(): Promise<Settings>;
  saveSettings(patch: Partial<Settings>): Promise<void>;
  get(id: string): Promise<Post | null>;
  /** 오래된 것부터 */
  list(status: Status[]): Promise<Post[]>;
  recent(n: number): Promise<Post[]>;
  /** 이미 만드는 중인 글이 있으면 null */
  insert(row: Pick<Post, 'drink' | 'theme'>): Promise<Post | null>;
  /** 상태가 from 중 하나이고 ready 열이 모두 채워졌을 때만 바꾼다. 못 바꿨으면 null (버튼 두 번 누르기 방지) */
  update(id: string, patch: Partial<Post>, from: Status[], ready?: (keyof Post)[]): Promise<Post | null>;
}

export function dbStore(db: Admin): Store {
  // deno-lint-ignore no-explicit-any
  const ok = <T>({ data, error }: { data: any; error: any }): T => {
    if (error) throw new Error(`db: ${error.message}`);
    return data;
  };
  return {
    settings: async () => ok(await db.from('ig_settings').select('*').eq('id', 1).single()),
    saveSettings: async (patch) => void ok(await db.from('ig_settings').update(patch).eq('id', 1)),
    get: async (id) => ok(await db.from('ig_posts').select('*').eq('id', id).maybeSingle()),
    list: async (status) => ok(await db.from('ig_posts').select('*').in('status', status).order('approved_at', { nullsFirst: false }).order('created_at')),
    recent: async (n) => ok(await db.from('ig_posts').select('*').order('created_at', { ascending: false }).limit(n)),
    insert: async (row) => {
      const res = await db.from('ig_posts').insert(row).select().single();
      if (res.error?.code === '23505') return null;
      return ok(res);
    },
    update: async (id, patch, from, ready = []) => {
      let q = db.from('ig_posts').update(patch).eq('id', id).in('status', from);
      for (const col of ready) q = q.not(col, 'is', null);
      return ok(await q.select().maybeSingle());
    },
  };
}
