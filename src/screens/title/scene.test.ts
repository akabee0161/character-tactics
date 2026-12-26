import { describe, expect, it } from 'vitest';
import { newSave } from '../../save/save';
import { CONFIRM_BACK_BTN, CONFIRM_ERASE_BTN, MAIN_BTN, NEW_BTN, SOUND_BTN } from './layout';
import { loadSoundOn } from '../../save/sound-setting';
import { inside, makeTestApp, tap, testRegistry } from '../shared/test-app';

describe('タイトル', () => {
  it('セーブが無いときは大きいボタンが「最初から」。新しいセーブを書いてステージ選択へ', () => {
    const app = makeTestApp();
    tap(app, inside(MAIN_BTN));
    expect(app.scene).toBe('select');
    expect(app.save).toEqual(newSave(testRegistry()));
    expect(app.services.storage.written()).not.toBeNull();
    expect(app.hasSave).toBe(true);
  });

  it('セーブが無いとき、小さい「最初から」は出ていないので押せない', () => {
    const app = makeTestApp();
    tap(app, inside(NEW_BTN));
    expect([app.scene, app.confirmNew]).toEqual(['title', false]);
  });

  const played = () => ({ ...newSave(testRegistry()), clearedStageIds: ['stage1'] });

  it('セーブがあるとき、大きいボタンは「続きから」。セーブはそのまま', () => {
    const app = makeTestApp({ save: played() });
    tap(app, inside(MAIN_BTN));
    expect(app.scene).toBe('select');
    expect(app.save.clearedStageIds).toEqual(['stage1']);
  });

  it('セーブがあるとき、「最初から」は先に確かめ、「もどる」か箱の外で取りやめる', () => {
    const app = makeTestApp({ save: played() });
    for (const cancel of [inside(CONFIRM_BACK_BTN), { x: 5, y: 900 }]) {
      tap(app, inside(NEW_BTN));
      expect([app.scene, app.confirmNew]).toEqual(['title', true]);
      tap(app, cancel);
      expect([app.scene, app.confirmNew]).toEqual(['title', false]);
    }
    expect(app.save.clearedStageIds).toEqual(['stage1']);
    expect(app.services.storage.written()).toBeNull();
  });

  it('「消して始める」で新しいセーブを書いてステージ選択へ', () => {
    const app = makeTestApp({ save: played() });
    tap(app, inside(NEW_BTN));
    tap(app, inside(CONFIRM_ERASE_BTN));
    expect([app.scene, app.confirmNew]).toEqual(['select', false]);
    expect(app.save).toEqual(newSave(testRegistry()));
    expect(app.services.storage.written()).not.toBeNull();
  });

  it('セーブを書けない環境でも先へ進み、hasSave は前の値を保つ', () => {
    const fresh = makeTestApp({ failWrites: true });
    tap(fresh, inside(MAIN_BTN));
    expect(fresh.scene).toBe('select');
    expect(fresh.hasSave).toBe(false);

    const loaded = makeTestApp({ save: played(), failWrites: true });
    tap(loaded, inside(NEW_BTN));
    tap(loaded, inside(CONFIRM_ERASE_BTN));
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
