import type { IconName } from '../engine/schema/icon-names';
import type { ItemId } from '../engine/schema/stage-events';

const ITEM_ICON: Record<ItemId, IconName> = {
  pendant: 'pendant', book: 'book', flag: 'banner', water: 'water', bell: 'bell', stone: 'gem',
};

/** アイテムの記号 */
export function itemIcon(id: ItemId): IconName {
  return ITEM_ICON[id];
}
