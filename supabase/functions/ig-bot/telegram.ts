// 텔레그램 Bot API. 주소에 토큰이 들어가므로 오류에 주소를 절대 남기지 않는다.
export type Button = { text: string; callback_data: string };
export type Msg = {
  message_id: number;
  text?: string;
  caption?: string;
  chat: { id: number; type: string };
  from?: { id: number; first_name?: string };
  photo?: { file_id: string; width: number; height: number }[];
  document?: { mime_type?: string };
  reply_to_message?: { message_id: number; text?: string; from?: { is_bot?: boolean } };
  migrate_to_chat_id?: number;
};
export type Update = {
  message?: Msg;
  callback_query?: { id: string; data?: string; from: { id: number; first_name?: string }; message?: Msg };
};

const token = () => Deno.env.get('TELEGRAM_BOT_TOKEN') ?? '';

// deno-lint-ignore no-explicit-any
export async function tg(method: string, body: unknown = {}): Promise<any> {
  let data;
  try {
    const res = await fetch(`https://api.telegram.org/bot${token()}/${method}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    data = await res.json();
  } catch {
    throw new Error(`telegram ${method}: network`);
  }
  if (!data.ok) throw new Error(`telegram ${method}: ${data.description}`);
  return data.result;
}

export const say = (chat: number, text: string, buttons?: Button[][]): Promise<Msg> =>
  tg('sendMessage', {
    chat_id: chat,
    text: text.slice(0, 4096),
    link_preview_options: { is_disabled: true },
    ...(buttons ? { reply_markup: { inline_keyboard: buttons } } : {}),
  });

/** 답장 칸이 바로 열리는 메시지 */
export const ask = (chat: number, text: string, placeholder: string): Promise<Msg> =>
  tg('sendMessage', {
    chat_id: chat,
    text,
    reply_markup: { force_reply: true, input_field_placeholder: placeholder.slice(0, 64) },
  });

export async function downloadPhoto(fileId: string): Promise<Uint8Array> {
  const file = await tg('getFile', { file_id: fileId });
  try {
    const res = await fetch(`https://api.telegram.org/file/bot${token()}/${file.file_path}`);
    if (!res.ok) throw new Error();
    return new Uint8Array(await res.arrayBuffer());
  } catch {
    throw new Error('telegram photo download failed');
  }
}
