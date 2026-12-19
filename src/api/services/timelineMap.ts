import { PersonData } from "../../models/type";

/** Month (`MM-yyyy`) -> day of month -> transaction IDs; day `-1` means no performed date. */
export type TimelineMap = Record<string, Record<number, string[]>>;

class TimelineMapApi {
  readonly storageKey = "timeline/map";

  load = (): TimelineMap => {
    try {
      const storedMap: unknown = JSON.parse(
        localStorage.getItem(this.storageKey) ?? "{}"
      );
      return this.#isTimelineMap(storedMap) ? storedMap : {};
    } catch {
      return {};
    }
  };

  persist = (timelineMap: TimelineMap): void => {
    localStorage.setItem(this.storageKey, JSON.stringify(timelineMap));
  };

  addTag = (
    timelineMap: TimelineMap,
    monthYear: string,
    day: number | undefined,
    id: string
  ): void => {
    const dayKey = day ?? -1;
    const tagIds = (timelineMap[monthYear] ??= {})[dayKey] ??= [];
    if (!tagIds.includes(id)) tagIds.push(id);
  };

  removeTag = (
    timelineMap: TimelineMap,
    monthYear: string,
    day: number | undefined,
    id: string
  ): void => {
    const days = timelineMap[monthYear];
    const dayKey = day ?? -1;
    const tagIds = days?.[dayKey];
    if (!tagIds) return;

    const tagIndex = tagIds.indexOf(id);
    if (tagIndex >= 0) tagIds.splice(tagIndex, 1);
    if (tagIds.length === 0) delete days[dayKey];
  };

  updateTag = (
    timelineMap: TimelineMap,
    monthYear: string,
    oldDay: number | undefined,
    newDay: number | undefined,
    index: number | undefined = undefined,
    id: string
  ): void => {
    const days = (timelineMap[monthYear] ??= {});
    const oldDayKey = oldDay ?? -1;
    const newDayKey = newDay ?? -1;
    const oldTagIds = days[oldDayKey];
    const oldIndex = oldTagIds?.indexOf(id) ?? -1;

    if (oldDayKey === newDayKey && index === undefined) return;

    if (oldTagIds && oldIndex >= 0) {
      oldTagIds.splice(oldIndex, 1);
      if (oldTagIds.length === 0) delete days[oldDayKey];
    }

    const newTagIds = (days[newDayKey] ??= []);
    let insertionIndex = index ?? newTagIds.length;
    if (
      oldDayKey === newDayKey &&
      oldIndex >= 0 &&
      index !== undefined &&
      oldIndex < index
    ) {
      insertionIndex -= 1;
    }
    insertionIndex = Math.max(0, Math.min(insertionIndex, newTagIds.length));
    newTagIds.splice(insertionIndex, 0, id);
  };

  createMonthMap = (
    persons: Record<string, PersonData>
  ): Record<number, string[]> => {
    const monthMap: Record<number, string[]> = {};

    // Preserve group order, then each person's transaction order, within each day.
    Object.values(persons)
      .sort((left, right) => left.index - right.index)
      .forEach((person) => {
        person.txIds.forEach((id) => {
          const tx = person.txs[id];
          if (tx) (monthMap[tx.performedAt ?? -1] ??= []).push(id);
        });
      });

    return monthMap;
  };

  #isTimelineMap(value: unknown): value is TimelineMap {
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
      return false;
    }

    return Object.values(value).every(
      (days) =>
        typeof days === "object" &&
        days !== null &&
        !Array.isArray(days) &&
        Object.values(days).every(
          (tagIds) =>
            Array.isArray(tagIds) && tagIds.every((id) => typeof id === "string")
        )
    );
  }
}

export const timelineMapApi = new TimelineMapApi();