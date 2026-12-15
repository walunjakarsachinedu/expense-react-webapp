import { Dropdown } from "primereact/dropdown";
import { InputSwitch } from "primereact/inputswitch";
import useExpenseStore from "../store/usePersonStore";
import { DefaultDateMode, ExpenseViewMode } from "../types/AppSettings";
import "./SettingsPanel.scss";

const dateModeOptions: { label: string; value: DefaultDateMode }[] = [
  { label: "Current date", value: "currentDate" },
  { label: "Use last selected date", value: "lastSelectedDate" },
  { label: "Empty", value: "empty" },
  { label: "Dynamic", value: "dynamic" },
];

const viewModeOptions: { label: string; value: ExpenseViewMode }[] = [
  { label: "Linear view", value: "linear" },
  { label: "Person grouped view", value: "personGrouped" },
];

export default function SettingsPanel() {
  const settings = useExpenseStore((store) => store.settings);
  const updateSettings = useExpenseStore((store) => store.updateSettings);

  return (
    <section className="settings-panel" aria-label="Settings">
      <div className="settings-panel__field">
        <label htmlFor="default-date-mode">Default date</label>
        <Dropdown
          inputId="default-date-mode"
          value={settings.defaultDateMode}
          options={dateModeOptions}
          optionLabel="label"
          optionValue="value"
          onChange={(event) => updateSettings({ defaultDateMode: event.value })}
          className="w-full"
        />
      </div>

      <div className="settings-panel__field">
        <label htmlFor="expense-view-mode">Set view type</label>
        <Dropdown
          inputId="expense-view-mode"
          value={settings.expenseViewMode}
          options={viewModeOptions}
          optionLabel="label"
          optionValue="value"
          disabled
          onChange={(event) => updateSettings({ expenseViewMode: event.value })}
          className="w-full"
        />
      </div>
    </section>
  );
}