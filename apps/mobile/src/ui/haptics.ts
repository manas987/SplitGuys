// One place for haptic feedback, so the feel stays consistent. Fire-and-forget; devices without a motor ignore it.
import * as Haptics from "expo-haptics";

const safe = (p: Promise<void>) => void p.catch(() => {});
export const haptic = {
  /** Picking something: a chip, a tab, a segment. */
  select: () => safe(Haptics.selectionAsync()),
  /** A press that starts something: the + button, a swipe that reveals delete. */
  tap: () => safe(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  /** Something saved or done. */
  success: () => safe(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  /** Something removed. */
  warn: () => safe(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)),
};
