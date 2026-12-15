import { Button } from "primereact/button";
import { useState } from "react";
import CenteredContent from "../components/common/CenteredContent";
import DayRangeFilter from "../components/common/DayRangeFilter";
import InlineSwitch from "../components/common/InlineSwitch";
import ConflictResolutionDialog from "../components/ConflictResolutionDialog";
import MonthlyNotes from "../components/MonthlyNotes";
import SettingsPanel from "../components/SettingsPanel";
import ExpensePanel from "../components/Transaction/ExpensePanel";
import TxSummary from "../components/Transaction/TxSummary";
import useMonthExpense from "../hooks/useMonthExpense";
import { TxType } from "../models/type";
import "./HomePage.scss";

const HomePage = () => {
  const { isLoading, error } = useMonthExpense();
  const [viewType, setViewType] = useState<"month"|"notes">("month");
  const [settingsExpanded, setSettingsExpanded] = useState(false);

  if (isLoading) return <div className="text-center m-5">Loading data...</div>;
  if (error) throw error;

  return (
    <>
      <CenteredContent>
        <div
          className={`flex flex-wrap justify-content-end align-items-center column-gap-2 row-gap-3 home-controls ${settingsExpanded && viewType === "month" ? "settings-open" : ""}`}
        >
          {viewType === "month" ? (
            <>
              <Button
                className="home-settings-toggle ml-2 mt-0 mr-2"
                style={{padding: "6px 8px"}}
                
                aria-label={settingsExpanded ? "Collapse settings" : "Expand settings"}
                aria-expanded={settingsExpanded}
                title="Settings"
                outlined
                size="small"
                onClick={() => setSettingsExpanded((expanded) => !expanded)}
              >
                <span className={`pi pi-cog mr-2`}></span>
                <span className={`pi ${settingsExpanded ? "pi-angle-up" : "pi-angle-down"}`}></span>
              </Button>
              <DayRangeFilter />
              <InlineSwitch
                values={[
                  { label: "View expense", key: "month" },
                  { label: "View notes", key: "notes" },
                ]}
                selectedValue={viewType}
                onSelect={(value: string) => setViewType(value as "month" | "notes")}
              />
            </>
          ) : (
            <InlineSwitch
              values={[
                { label: "View expense", key: "month" },
                { label: "View notes", key: "notes" },
              ]}
              selectedValue={viewType}
              onSelect={(value: string) => setViewType(value as "month" | "notes")}
            />
          )}
        </div>
        {viewType === "month" && settingsExpanded && (
          <div className="home-settings-content">
            <SettingsPanel />
            <br />
          </div>
        )}
      </CenteredContent>
      {
        viewType == 'month' 
          ? <>
            <TxSummary></TxSummary>
            <br />
            <ExpensePanel type={TxType.Expense}></ExpensePanel>
            <br />
            <ExpensePanel type={TxType.Income}></ExpensePanel>
            <br />
            <ExpensePanel type={TxType.UpcomingExpense}></ExpensePanel>
            <br /> <br />
          </> 
          : <>
            <CenteredContent>
              <MonthlyNotes></MonthlyNotes>
            </CenteredContent>
          </>
      }
      <ConflictResolutionDialog />
    </>
  );
};

export default HomePage;
