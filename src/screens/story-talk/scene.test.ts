import { describe, expect, it } from 'vitest';
import type { App } from '../shared/app';
import { makeTestApp, tap } from '../shared/test-app';
import { startStoryTalk } from './scene';

const LINES = [{ speaker: 'gau', text: 'まだ何かあるはずだぜ。' }, { speaker: null, text: 'おわり' }];

function readThrough(app: App): void {
  for (let i = 0; i < 40 && app.scene === 'storyTalk'; i++) tap(app, { x: 270, y: 800 });
}

describe('戦わない会話', () => {
  it('読み終えると選択に戻り、送った位置が変わらない。鍵を渡すと既読になってセーブされる', () => {
    const app = makeTestApp();
    app.select.scrollY = 120;
    startStoryTalk(app, LINES, 'stage1/v1:0');
    expect(app.scene).toBe('storyTalk');
    readThrough(app);
    expect([app.scene, app.select.scrollY, app.storyTalk]).toEqual(['select', 120, null]);
    expect(JSON.parse(app.services.storage.written()!).readTalks).toEqual(['stage1/v1:0']);
  });

  it('鍵が無ければ、読んでもセーブは変わらない', () => {
    const app = makeTestApp();
    const before = app.save;
    startStoryTalk(app, LINES, null);
    readThrough(app);
    expect(app.save).toBe(before);
    expect(app.services.storage.written()).toBeNull();
  });

  it('会話が空なら、すぐ選択へ', () => {
    const app = makeTestApp();
    startStoryTalk(app, [], null);
    expect(app.scene).toBe('select');
  });
});
