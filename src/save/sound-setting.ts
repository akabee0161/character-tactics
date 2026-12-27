/** 音のあり・なし。セーブとは別の鍵に置く（「最初から」で消えない） */
import type { StorageLike } from './save';

const SOUND_KEY = 'character-tactics/sound';

/** 値が 'off' のときだけ false */
export function loadSoundOn(storage: StorageLike): boolean {
  try {
    return storage.getItem(SOUND_KEY) !== 'off';
  } catch {
    return true;
  }
}

export function writeSoundOn(storage: StorageLike, on: boolean): void {
  try {
    storage.setItem(SOUND_KEY, on ? 'on' : 'off');
  } catch {
    // 書けない環境では、その回だけ効く
  }
}
