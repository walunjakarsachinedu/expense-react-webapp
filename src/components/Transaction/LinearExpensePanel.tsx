import { Accordion, AccordionTab } from "primereact/accordion";
import { Button } from "primereact/button";
import { Divider } from "primereact/divider";
import { Dialog } from "primereact/dialog";
import { InputText } from "primereact/inputtext";
import type { MenuItem } from "primereact/menuitem";
import { useContext, useState } from "react";
import { Tx, TxType } from "../../models/type";
import useExpenseStore from "../../store/usePersonStore";
import personUtils from "../../utils/personUtils";
import utils from "../../utils/utils";
import { CMContext } from "../ContextMenuProvider";
import { AutoCollapse } from "../AutoCollapse";
import CenteredContent from "../common/CenteredContent";
import TxTag from "./TxTag";
import "./LinearExpensePanel.scss";

type TimelineEntry = {
  id: string;
  personId: string;
  type: TxType;
  tx: Tx;
};

type PendingPersonCreation = {
  type: TxType;
  onSelect: (personId: string) => void;
};

const LinearExpensePanel = () => {
  const { showCtxMenu } = useContext(CMContext);
  const monthYear = useExpenseStore((store) => store.monthYear);
  const timelineMap = useExpenseStore((store) => store.timelineMap[store.monthYear]);
  const persons = useExpenseStore((store) => store.persons);
  const filter = useExpenseStore((store) => store.filter);
  const addPerson = useExpenseStore((store) => store.addPerson);
  const addExpense = useExpenseStore((store) => store.addExpense);
  const deleteExpense = useExpenseStore((store) => store.deleteExpense);
  const moveExpense = useExpenseStore((store) => store.moveExpense);
  const updateName = useExpenseStore((store) => store.updateName);
  const [collapsedDays, setCollapsedDays] = useState<Set<number>>(() => new Set());
  const [pendingPersonCreation, setPendingPersonCreation] =
    useState<PendingPersonCreation | null>(null);
  const [newPersonName, setNewPersonName] = useState("");

  const personByTxId = new Map<string, Omit<TimelineEntry, "id">>();
  Object.values(persons).forEach((person) => {
    if (person.type === TxType.UpcomingExpense) return;
    Object.values(person.txs).forEach((tx) => {
      personByTxId.set(tx._id, { personId: person._id, type: person.type, tx });
    });
  });

  const days = Object.keys(timelineMap ?? {})
    .map(Number)
    .filter(Number.isFinite)
    .sort((left, right) => {
      if (left === -1) return right === -1 ? 0 : 1;
      if (right === -1) return -1;
      return right - left;
    });

  const toggleDay = (day: number) => {
    setCollapsedDays((current) => {
      const next = new Set(current);
      if (next.has(day)) next.delete(day);
      else next.add(day);
      return next;
    });
  };

  const addExpenseForPerson = (personId: string, day: number) => {
    addExpense(personId);
    const updatedPerson = useExpenseStore.getState().persons[personId];
    const id = updatedPerson.txIds[updatedPerson.txIds.length - 1];
    const tx = updatedPerson.txs[id];
    if (!tx) return;

    useExpenseStore.getState().updateExpense(id, personId, {
      tag: tx.tag,
      money: tx.money,
      performedAt: day === -1 ? undefined : day,
    });
    setCollapsedDays((current) => {
      const next = new Set(current);
      next.delete(day);
      return next;
    });
  };

  const createPersonAndSelect = (
    type: TxType,
    onSelect: (personId: string) => void
  ) => {
    setNewPersonName("");
    setPendingPersonCreation({ type, onSelect });
  };

  const submitNewPerson = () => {
    const name = newPersonName.trim();
    if (!name || !pendingPersonCreation) return;

    const existingIds = new Set(Object.keys(useExpenseStore.getState().persons));
    addPerson(pendingPersonCreation.type);
    const person = Object.values(useExpenseStore.getState().persons).find(
      (candidate) => !existingIds.has(candidate._id)
    );
    if (person) {
      updateName(person._id, name);
      pendingPersonCreation.onSelect(person._id);
    }
    setPendingPersonCreation(null);
  };

  const closeNewPersonDialog = () => {
    setPendingPersonCreation(null);
    setNewPersonName("");
  };

  const getPersonMenuItems = (
    onSelect: (personId: string) => void,
    selectedPersonId?: string
  ): MenuItem[] => {
    const currentPersons = Object.values(useExpenseStore.getState().persons);
    const items: MenuItem[] = [];

    [TxType.Expense, TxType.Income].forEach((type) => {
      items.push({ label: type, disabled: true });
      currentPersons
        .filter((person) => person.type === type)
        .sort((left, right) => left.index - right.index)
        .forEach((person) => {
          items.push({
            label: person.name.trim() || "Unnamed person",
            icon: type === TxType.Income ? "pi pi-arrow-down-left" : "pi pi-arrow-up-right",
            disabled: person._id === selectedPersonId,
            command: () => onSelect(person._id),
          });
        });
      items.push({
        label: `New ${type.toLowerCase()} person`,
        icon: "pi pi-plus",
        command: () => createPersonAndSelect(type, onSelect),
      });
      if (type === TxType.Expense) items.push({ separator: true });
    });

    return items;
  };

  const showAddMenu = (event: React.MouseEvent, day: number) => {
    showCtxMenu(
      event,
      getPersonMenuItems((personId) => addExpenseForPerson(personId, day))
    );
  };

  const showPersonMenu = (event: React.MouseEvent, entry: TimelineEntry) => {
    showCtxMenu(
      event,
      getPersonMenuItems(
        (personId) => moveExpense(entry.id, entry.personId, personId),
        entry.personId
      )
    );
  };

  const showDayActions = (event: React.MouseEvent, entries: TimelineEntry[]) => {
    const items: MenuItem[] = [
      {
        label: "Copy",
        icon: "pi pi-clipboard",
        command: () => {
          const text = entries
            .map(({ type, tx }) => `${type}: ${tx.money ?? "N/A"} - ${tx.tag ?? "N/A"}`)
            .join("\n");
          navigator.clipboard.writeText(text);
        },
      },
      {
        label: "Delete",
        icon: "pi pi-trash",
        command: () => {
          entries.forEach(({ id, personId }) => deleteExpense(id, personId));
        },
      },
    ];
    showCtxMenu(event, items);
  };

  const getEntries = (day: number): TimelineEntry[] =>
    (timelineMap?.[day] ?? []).flatMap((id) => {
      const entry = personByTxId.get(id);
      if (!entry || !personUtils.isTxSatisfyFilter(id, filter)) return [];
      return [{ id, ...entry }];
    });

  return (
    <CenteredContent>
      <Accordion
        activeIndex={0}
        style={{ backgroundColor: "var(--surface-ground) !important" }}
      >
        <AccordionTab
          header={<div className="font-bold">Transactions</div>}
          style={{ backgroundColor: "var(--surface-ground) !important" }}
        >
          <div className="linear-transactions">
            {days.map((day) => {
              const entries = getEntries(day);
              if (!entries.length) return null;

              const dayTotal = entries.reduce(
                (total, entry) => total + (entry.tx.money ?? 0),
                0
              );
              const isCollapsed = collapsedDays.has(day);
              const dateLabel =
                day === -1
                  ? "No date"
                  : `${day} ${utils.getShortMonthName(monthYear)}`;

              return (
                <div className="linear-day" key={day}>
                  <div className="flex justify-content-between align-items-center">
                    <div className="mr-2 flex align-items-center">
                      <i
                        className={`pi ${isCollapsed ? "pi-angle-right" : "pi-angle-down"} mt-1 mr-2 cursor-pointer`}
                        aria-label={isCollapsed ? "Expand day" : "Collapse day"}
                        onClick={() => toggleDay(day)}
                      />
                      <span className="linear-day-date text-500">{dateLabel}</span>
                      <i
                        className="ml-3 pi pi-plus icon-btn add-btn border-primary font-semibold cursor-pointer"
                        aria-label={`Add transaction to ${dateLabel}`}
                        onClick={(event) => showAddMenu(event, day)}
                      />
                      <i
                        className="ml-3 mr-2 pi pi-ellipsis-h icon-btn add-btn font-semibold cursor-pointer"
                        aria-label={`More actions for ${dateLabel}`}
                        onClick={(event) => showDayActions(event, entries)}
                      />
                    </div>
                    <div className="flex align-items-center">
                      {utils.formatNumber(dayTotal)} <span className="pl-1 text-500"> /-</span>
                    </div>
                  </div>
                  <AutoCollapse isOpen={!isCollapsed}>
                    <br />
                    <div className="flex align-items-center flex-wrap gap-2 mt-2">
                      {entries.map((entry) => (
                        <div className="linear-tag-entry" key={entry.id}>
                          <button
                            type="button"
                            className="linear-tag-owner"
                            aria-label={`Change person for ${entry.type.toLowerCase()} transaction`}
                            title="Change person"
                            onClick={(event) => showPersonMenu(event, entry)}
                          >
                            <i
                              className={`linear-tag-type-icon pi ${entry.type === TxType.Income ? "pi-arrow-down-left" : "pi-arrow-up-right"}`}
                              aria-hidden="true"
                            />
                            <span
                              className="linear-tag-person"
                              title={persons[entry.personId]?.name}
                            >
                              {persons[entry.personId]?.name}
                            </span>
                          </button>
                          <TxTag
                            id={entry.id}
                            personId={entry.personId}
                            allowDateEditing={false}
                          />
                        </div>
                      ))}
                    </div>
                  </AutoCollapse>
                  <Divider className="mt-4" />
                </div>
              );
            })}
          </div>
        </AccordionTab>
      </Accordion>
      <Dialog
        header={`New ${pendingPersonCreation?.type.toLowerCase() ?? ""} person`}
        visible={pendingPersonCreation !== null}
        onHide={closeNewPersonDialog}
        modal
        draggable={false}
        dismissableMask={false}
        style={{ width: "min(24rem, calc(100vw - 2rem))" }}
        footer={
          <div className="flex justify-content-end gap-2">
            <Button
              label="Cancel"
              severity="secondary"
              outlined
              size="small"
              onClick={closeNewPersonDialog}
            />
            <Button
              label="Create"
              icon="pi pi-check"
              size="small"
              disabled={!newPersonName.trim()}
              onClick={submitNewPerson}
            />
          </div>
        }
      >
        <div className="flex flex-column gap-2">
          <label htmlFor="linear-new-person-name">Person name</label>
          <InputText
            id="linear-new-person-name"
            autoFocus
            className="w-full"
            value={newPersonName}
            maxLength={50}
            onChange={(event) => setNewPersonName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                submitNewPerson();
              }
            }}
          />
        </div>
      </Dialog>
    </CenteredContent>
  );
};

export default LinearExpensePanel;