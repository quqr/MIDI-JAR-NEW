import type { DrillQuestion, QuizQuestion } from "@/types";
import type { ScheduledItem } from "./sessionHelpers";

interface QueueItem extends ScheduledItem {
  dueAt: number;
}

export interface ScheduleContext {
  unlimited: boolean;
  length: number;
  isAnswered: (index: number) => boolean;
  build: (item: ScheduledItem) => DrillQuestion | null;
  apply: (target: number, question: QuizQuestion) => void;
}

/**
 * 错题回炉与易混对照的排期器。
 * - 限定题量：直接替换后续未作答的槽位（优先 offsets[0]，被占则顺延）；
 * - 不限题量：进队列，按 slotIndex 到期取出。
 */
export class DrillScheduler {
  private requeueQueue: QueueItem[] = [];
  private contrastQueue: QueueItem[] = [];
  private reservedSlots = new Set<number>();

  reset(): void {
    this.requeueQueue = [];
    this.contrastQueue = [];
    this.reservedSlots = new Set<number>();
  }

  takeQueued(slotIndex: number): ScheduledItem | null {
    for (const queue of [this.requeueQueue, this.contrastQueue]) {
      const index = queue.findIndex((item) => item.dueAt <= slotIndex);
      if (index >= 0) return queue.splice(index, 1)[0] ?? null;
    }
    return null;
  }

  schedule(
    queueKind: "requeue" | "contrast",
    item: ScheduledItem,
    fromIndex: number,
    offsets: readonly number[],
    context: ScheduleContext,
  ): void {
    if (context.unlimited) {
      const queue =
        queueKind === "requeue" ? this.requeueQueue : this.contrastQueue;
      queue.push({ ...item, dueAt: fromIndex + (offsets[0] ?? 2) });
      return;
    }
    for (const offset of offsets) {
      const target = fromIndex + offset;
      if (target >= context.length) continue;
      if (context.isAnswered(target)) continue;
      if (this.reservedSlots.has(target)) continue;
      const question = context.build(item);
      if (!question) continue;
      context.apply(target, question);
      this.reservedSlots.add(target);
      return;
    }
  }
}

