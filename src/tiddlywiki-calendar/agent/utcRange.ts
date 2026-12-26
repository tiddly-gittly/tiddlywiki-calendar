import type { ITiddlyWiki } from 'tiddlywiki';

export function utcRange(start: string, end: string, utilities: ITiddlyWiki['utils']) {
  return [start, end].map(value => {
    const date = new Date(value);
    if (!/^\d{4}-/u.test(value) || !Number.isFinite(+date) || ![date.toISOString(), date.toISOString().replace('.000Z', 'Z')].includes(value)) {
      throw new Error('请使用 UTC 时间，格式为 YYYY-MM-DDTHH:mm:ssZ');
    }
    return utilities.stringifyDate(date);
  });
}
