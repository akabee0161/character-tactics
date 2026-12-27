import { describe, expect, it } from 'vitest';
import { loadSoundOn, writeSoundOn } from '../../save/sound-setting';
import { createApp, toggleSound } from './app';
import { makeTestApp, memoryStorage, testRegistry } from './test-app';

describe('音の設定の保存先', () => {
  // 試遊（?trial）は進行のセーブをメモリにだけ書く。音の設定はそれと別に残す
  it('進行のセーブの保存先ではなく、設定の保存先から読み、そこへ書く', () => {
    const storage = memoryStorage();
    const settings = memoryStorage();
    writeSoundOn(settings, false);
    const app = createApp(testRegistry(), null, { ...makeTestApp().services, storage, settings });
    expect(app.soundOn).toBe(false);
    toggleSound(app);
    expect([loadSoundOn(settings), storage.getItem('character-tactics/sound')]).toEqual([true, null]);
  });
});
