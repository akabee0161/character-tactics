import type { IconName } from '../engine/schema/icon-names';
import type { ItemId } from '../engine/schema/stage-events';

const ITEM_ICON: Partial<Record<ItemId, IconName>> = { pendant: 'pendant', book: 'book', flag: 'banner' };

/** アイテムの記号。ザルバ用の 3 つの絵はまだ無いので、星で代える */
export function itemIcon(id: ItemId): IconName {
  return ITEM_ICON[id] ?? 'star';
}
