import { describe, expect, it } from 'vitest';
import { formatHostMessage } from '../../src/i18n.js';
import {
  getBcp47,
  interpolateNamedParams,
  normalizeHostLanguage,
  SUPPORTED_LOCALES,
} from '../../src/shared/locales.js';

describe('Extension Host i18n loader', () => {
  it('resolves translations across all 9 languages and interpolates positional args', () => {
    expect(SUPPORTED_LOCALES).toEqual(['en', 'zh-cn', 'zh-tw', 'es', 'ja', 'ko', 'fr', 'pt-br', 'uk']);

    expect(formatHostMessage('en', 'hover.tsTitle')).toBe('Timestamp Preview');
    expect(formatHostMessage('zh-cn', 'hover.tsTitle')).toBe('时间戳预览');
    expect(formatHostMessage('zh-tw', 'hover.tsTitle')).toBe('時間戳預覽');
    expect(formatHostMessage('es', 'hover.tsTitle')).toBe('Vista de marca');
    expect(formatHostMessage('ja', 'hover.tsTitle')).toBe('タイムスタンプ');
    expect(formatHostMessage('ko', 'hover.tsTitle')).toBe('타임스탬프 미리보기');
    expect(formatHostMessage('fr', 'hover.tsTitle')).toBe('Aperçu de l’horodatage');
    expect(formatHostMessage('pt-br', 'hover.tsTitle')).toBe('Prévia de timestamp');
    expect(formatHostMessage('uk', 'hover.tsTitle')).toBe('Перегляд мітки часу');

    expect(formatHostMessage('zh-cn', 'hover.localTime', 'UTC+8')).toBe('本地时间 (UTC+8)');
    expect(formatHostMessage('en', 'toast.insertedMulti', 3)).toBe('Inserted 3 values across cursors');

    // Host language normalization & BCP-47 mapping for new locales
    expect(normalizeHostLanguage('fr-CA')).toBe('fr');
    expect(normalizeHostLanguage('pt-BR')).toBe('pt-br');
    expect(normalizeHostLanguage('pt-PT')).toBe('pt-br');
    expect(normalizeHostLanguage('pt')).toBe('pt-br');
    expect(normalizeHostLanguage('uk-UA')).toBe('uk');
    expect(getBcp47('fr')).toBe('fr-FR');
    expect(getBcp47('pt-br')).toBe('pt-BR');
    expect(getBcp47('uk')).toBe('uk-UA');
  });

  it('falls back to key when key is missing', () => {
    expect(formatHostMessage('en', 'non.existent.key')).toBe('non.existent.key');
  });

  it('interpolates named webview params literally without expanding $& or $$ patterns', () => {
    expect(interpolateNamedParams('No matches for "{q}"', { q: '$& $$ $\'' })).toBe(
      'No matches for "$& $$ $\'"'
    );
    expect(interpolateNamedParams('Total {n} ({ver})', { n: 5, ver: 'V7' })).toBe('Total 5 (V7)');
  });
});
