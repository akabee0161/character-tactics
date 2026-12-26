/** Web Audio で会話の音を鳴らす。音声ファイルは使わない。使えない環境では何もせず、例外を外へ出さない */
import { BLIP_HZ } from './talk-blip';
import type { BlipKind } from './talk-blip';

export type TalkSound = {
  blip(kind: BlipKind): void;
  /** ブラウザは操作の前に音を出せないので、指の操作のたびに呼ぶ */
  unlock(): void;
};

const LENGTH_SEC = 0.035;
const VOLUME = 0.04;

export function makeTalkSound(): TalkSound {
  let audio: AudioContext | null = null;
  return {
    unlock() {
      try {
        audio ??= new AudioContext();
        // 止まっている（suspended）か、割り込まれた（iOS の interrupted）ときに起こす。断られても遊びは続ける
        if (audio.state !== 'running') void audio.resume().catch(() => {});
      } catch {
        // 音が使えないブラウザ
      }
    },
    blip(kind) {
      if (audio === null || audio.state !== 'running') return;
      try {
        const now = audio.currentTime;
        const osc = audio.createOscillator();
        const gain = audio.createGain();
        osc.type = 'square';
        osc.frequency.value = BLIP_HZ[kind];
        gain.gain.setValueAtTime(VOLUME, now);
        gain.gain.linearRampToValueAtTime(0, now + LENGTH_SEC);
        osc.connect(gain).connect(audio.destination);
        osc.start(now);
        osc.stop(now + LENGTH_SEC);
      } catch {
        // 鳴らせなくても会話は進める
      }
    },
  };
}
