import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FACE_PX } from '../../render/sprites';
import { SPEECH_BODY_X, SPEECH_MAX_LINES, speechLines } from './layout';

describe('speechLines', () => {
  it('明示的な改行で分かれる', () => {
    expect(speechLines('あ\nい')).toEqual(['あ', 'い']);
  });

  it('折り返し幅を超えたら折り返す', () => {
    expect(speechLines('あ'.repeat(60)).length).toBeGreaterThan(1);
  });

  it('半角文字は全角の半分の幅で数える', () => {
    // 同じ文字数なら、半角だけの行は全角だけの行より折り返しが少ない
    const half = speechLines('a'.repeat(40)).length;
    const full = speechLines('あ'.repeat(40)).length;
    expect(half).toBeLessThan(full);
  });
});

describe('戦闘中のセリフ', () => {
  it('本文は顔の右から始まる', () => {
    // drawSpeechBar は顔の中心を x+36 に置く
    expect(SPEECH_BODY_X).toBeGreaterThanOrEqual(36 + FACE_PX.large / 2 + 8);
  });

  it('assets/lines のセリフは、どれもセリフ欄の行数に収まる', () => {
    const dir = 'assets/lines';
    for (const name of readdirSync(dir)) {
      if (!name.endsWith('.json')) continue;
      const lines = JSON.parse(readFileSync(join(dir, name), 'utf8')) as Record<string, string>;
      for (const [key, text] of Object.entries(lines)) {
        expect(speechLines(text).length, `${name} の ${key}`).toBeLessThanOrEqual(SPEECH_MAX_LINES);
      }
    }
  });
});
