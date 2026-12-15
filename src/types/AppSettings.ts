export type DefaultDateMode =
  | "currentDate"
  | "lastSelectedDate"
  | "empty"
  | "dynamic";

export type ExpenseViewMode = "linear" | "personGrouped";

export type AppSettings = {
  defaultDateMode: DefaultDateMode;
  expenseViewMode: ExpenseViewMode;
};

export const defaultAppSettings: AppSettings = {
  defaultDateMode: "dynamic",
  expenseViewMode: "personGrouped",
};