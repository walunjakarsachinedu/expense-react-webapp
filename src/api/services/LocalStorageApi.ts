import { LocalStorageValues } from "../../types/LocalStorageValues";
import { AppSettings, defaultAppSettings } from "../../types/AppSettings";

export default class LocalStorageApi {
  static readonly provider = new LocalStorageApi();

  getSelectedMonthYear(): { month: string; year: string } {
    const now: Date = new Date();
    const month = localStorage.getItem(LocalStorageValues.month);
    const year = localStorage.getItem(LocalStorageValues.year);
    return {
      month: month ?? `${now.getMonth() + 1}`,
      year: year ?? `${now.getFullYear()}`,
    };
  }

  storeSelectedMonthYear({ month, year }: { month: string; year: string }) {
    localStorage.setItem(LocalStorageValues.month, month);
    localStorage.setItem(LocalStorageValues.year, year);
  }

  getAppSettings(): AppSettings {
    const storedSettings = localStorage.getItem(LocalStorageValues.appSettings);
    if (!storedSettings) return defaultAppSettings;

    try {
      const parsed = JSON.parse(storedSettings) as Partial<AppSettings>;
      return {
        ...defaultAppSettings,
        ...parsed,
        defaultDateMode:
          parsed.defaultDateMode &&
          ["currentDate", "lastSelectedDate", "empty", "dynamic"].includes(
            parsed.defaultDateMode
          )
            ? parsed.defaultDateMode
            : defaultAppSettings.defaultDateMode,
        expenseViewMode:
          parsed.expenseViewMode === "linear" ||
          parsed.expenseViewMode === "personGrouped"
            ? parsed.expenseViewMode
            : defaultAppSettings.expenseViewMode,
      };
    } catch {
      return defaultAppSettings;
    }
  }

  storeAppSettings(settings: AppSettings) {
    localStorage.setItem(LocalStorageValues.appSettings, JSON.stringify(settings));
  }
}
