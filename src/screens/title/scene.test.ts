import { describe, expect, it } from 'vitest';
import { newSave } from '../../save/save';
import { NEW_BTN, CONTINUE_BTN, SOUND_BTN } from './layout';
import { loadSoundOn } from '../../save/sound-setting';
import { inside, makeTestApp, tap, testRegistry } from '../shared/test-app';

describe('タイトル', () => {
  it('「最初から」で新しいセーブを書いてステージ選択へ', () => {
    const app = makeTestApp();
    tap(app, inside(NEW_BTN));
    expect(app.scene).toBe('select');
    expect(app.save).toEqual(newSave(testRegistry()));
    expect(app.services.storage.written()).not.toBeNull();
    expect(app.hasSave).toBe(true);
  });

  it('セーブが無いとき「続きから」は押せない', () => {
    const app = makeTestApp();
    expect(app.hasSave).toBe(false);
    tap(app, inside(CONTINUE_BTN));
    expect(app.scene).toBe('title');
  });

  it('セーブがあるとき「続きから」でステージ選択へ', () => {
    const app = makeTestApp({ save: newSave(testRegistry()) });
    tap(app, inside(CONTINUE_BTN));
    expect(app.scene).toBe('select');
  });

  it('セーブを書けない環境でも先へ進み、hasSave は前の値を保つ', () => {
    const fresh = makeTestApp({ failWrites: true });
    tap(fresh, inside(NEW_BTN));
    expect(fresh.scene).toBe('select');
    expect(fresh.hasSave).toBe(false);

    const loaded = makeTestApp({ save: newSave(testRegistry()), failWrites: true });
    tap(loaded, inside(NEW_BTN));
    expect(loaded.scene).toBe('select');
    expect(loaded.hasSave).toBe(true);
  });
});

describe('タイトルの音のボタン', () => {
  it('音のボタンで切り替わって覚え、画面は替わらない', () => {
    const app = makeTestApp();
    expect(app.soundOn).toBe(true);
    tap(app, inside(SOUND_BTN));
    expect([app.scene, app.soundOn, loadSoundOn(app.services.storage)]).toEqual(['title', false, false]);
    tap(app, inside(SOUND_BTN));
    expect([app.soundOn, loadSoundOn(app.services.storage)]).toEqual([true, true]);
  });
});
