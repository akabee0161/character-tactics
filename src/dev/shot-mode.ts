/** 撮影モード（?shot / ?shot=<種>）。乱数の種と時計を固定し、コマを手で進めて、毎回同じ絵を撮れるようにする */
export type ShotMode = { seed: number };

export function parseShotMode(search: string): ShotMode | null {
  const params = new URLSearchParams(search);
  if (!params.has('shot')) return null;
  const raw = params.get('shot') ?? '';
  if (raw === '') return { seed: 1 };
  if (!/^\d+$/.test(raw)) return null;
  return { seed: Number(raw) };
}
