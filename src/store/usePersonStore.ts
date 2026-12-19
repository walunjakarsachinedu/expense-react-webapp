import { mountStoreDevtool } from "simple-zustand-devtools";
import { create, StateCreator } from "zustand";
import { immer } from "zustand/middleware/immer";
import {
  inMemoryCache,
  InMemoryCacheCategory,
} from "../api/cache/InMemoryCacheApi";
import { monthCacheApi } from "../api/cache/MonthCacheApi";
import { monthExpenseRepository } from "../api/repository/MonthExpenseRepository";
import LocalStorageApi from "../api/services/LocalStorageApi";
import { mode } from "../config";
import applyMiddleware from "../middleware/core/applyMiddleware";
import {
  ConflictPerson,
  Filter,
  MonthData,
  MonthDiff,
  MonthlyNotes,
  PersonData,
  SyncStates,
  Tx,
  TxType
} from "../models/type";
import { AppSettings } from "../types/AppSettings";
import { Prettify } from "../types/Prettify";
import Constants from "../utils/constants";
import { ObjectId } from "../utils/objectid";
import { patchProcessing } from "../utils/PatchProcessing";
import personUtils from "../utils/personUtils";
import Timer from "../utils/Timer";
import utils from "../utils/utils";
import { TimelineMap, timelineMapApi } from "../api/services/timelineMap";

export type ExpenseStore = {
  syncState: SyncStates;
  /** store in format: mm-yyyy. e.g. 10-2025. */
  monthYear: string;
  /** use to track changes in `monthYear`. */
  previousMonthYear: string;
  persons: Record<string, PersonData>;
  personIds: { id: string; type: TxType }[]; // for maintaining order
  timelineMap: TimelineMap;
  monthlyNotes: MonthlyNotes;
  settings: AppSettings;
  lastManuallyEnteredDate?: number;

  conflicts?: ConflictPerson[];
  isConflictsFound: boolean;

  filter: Filter;

  setSyncState: (state: SyncStates) => void;
  setConflicts: (conflicts: ConflictPerson[]) => void;
  clearConflicts: () => void;

  updateMonthlyNotes: (notes: string) => void;

  setMonthYear: (monthYear: string) => void;
  updateSettings: (settings: Partial<AppSettings>) => void;
  rememberManuallyEnteredDate: (day: number | undefined) => void;
  /** Use to apply changes from server to client. */
  applyChanges: (updateDiff: MonthDiff) => void;
  setMonthData: (monthYear: string, monthData: MonthData) => void;
  getMonthData: () => MonthData;
  addPerson: (type: TxType) => void;
  deletePerson: (id: string) => void;
  updateName: (id: string, name: string) => void;
  updatePersonIndex: (id: string, index: number) => void;
  copyPerson: (id: string) => void;

  addExpense: (personId: string) => void;
  deleteExpense: (id: string, personId: string) => void;
  moveExpense: (id: string, fromPersonId: string, toPersonId: string) => void;
  updateExpense: (
    id: string,
    personId: string,
    tx: Prettify<Omit<Tx, "_id" | "index">>
  ) => void;
  updateExpenseIndex: (id: string, index: number, personId: string) => void;
  /** clear data of current month from store. */
  clear: () => void;
  updateFilter: (filter: Filter) => void;
  delayDebounceTimer: () => void;
};

let timer: Timer;

const personStore: StateCreator<ExpenseStore, [], [["zustand/immer", never]]> =
  immer<ExpenseStore, [], []>((set, get, storeApi) => {
    timer = setupDebounceTimer();
    const selectedMonth =
      localStorage.getItem(Constants.monthStorageKey) ??
      utils.formatToMonthYear(Date.now());
    if(!localStorage.getItem(Constants.monthStorageKey)) {
      localStorage.setItem(Constants.monthStorageKey, selectedMonth);
    }
    const settings = LocalStorageApi.provider.getAppSettings();

    return {
      syncState: "none",
      monthYear: selectedMonth,
      previousMonthYear: selectedMonth,
      persons: {},
      personIds: [],
      timelineMap: timelineMapApi.load(),
      isConflictsFound: false,
      monthlyNotes: {
        notes: ""
      } as MonthlyNotes,
      settings,
      lastManuallyEnteredDate: undefined,
      filter: {},

      setSyncState: (state) => {
        set((store) => {
          if(store.syncState == "none" && state == "synced") return;
          store.syncState = state;
        })
      },
      setConflicts: (conflicts) => {
        if (!conflicts.length) return;
        set((_) => ({
          isConflictsFound: true,
          conflicts: conflicts,
        }));
      },
      clearConflicts: () => {
        set((store) => {
          store.isConflictsFound = false;
          store.conflicts = [];
        });
      },

      updateMonthlyNotes: (notes: string) => {
        set((store) => {
          if(!store.monthlyNotes._id) store.monthlyNotes._id = ObjectId.getId();
          store.monthlyNotes.notes = notes;
        }) 
      },

      setMonthYear: (monthYear: string) => {
        // save change considering: user is changing month
        timer.timeout();

        // in-memory caching before switching to different month
        inMemoryCache.setCache<MonthData>(
          InMemoryCacheCategory.PersonMonthlyData,
          storeApi.getState().monthYear,
          storeApi.getState().getMonthData()
        );

        set((store) => {
          store.previousMonthYear = store.monthYear;
          if (store.monthYear !== monthYear) {
            store.lastManuallyEnteredDate = undefined;
          }
          store.monthYear = monthYear;
          store.setSyncState("synced");
        });
        localStorage.setItem(Constants.monthStorageKey, monthYear);

        // clearing cache if month is different
        if(!monthCacheApi.isMonthCached()) monthCacheApi.clear();
      },
      updateSettings: (updates) => {
        set((store) => {
          store.settings = { ...store.settings, ...updates };
        });
        LocalStorageApi.provider.storeAppSettings(get().settings);
      },
      rememberManuallyEnteredDate: (day) => {
        if (day !== undefined && (!Number.isInteger(day) || day < 1 || day > 31)) return;
        set((store) => {
          store.lastManuallyEnteredDate = day;
        });
      },
      getMonthData: () => {
        return {
          persons: storeApi.getState().persons, 
          monthlyNotes: storeApi.getState().monthlyNotes
        };
      },
      applyChanges: (updateDiff: MonthDiff) => {
        set((store) => {
          const { monthlyNotes } = updateDiff;
          store.persons = personUtils.applyChanges(
            store,
            updateDiff
          );
          store.personIds = Object.values(store.persons)
            .sort((a, b) => a.index - b.index)
            .map((person) => ({ id: person._id, type: person.type }));
          if(monthlyNotes) store.monthlyNotes = monthlyNotes;
          store.timelineMap[store.monthYear] = timelineMapApi.createMonthMap(store.persons);

          if(store.filter.filteredTxIds) {
            [
              ...updateDiff.added ?? [], 
              ...updateDiff.updated?.map(({_id}) => storeApi.getState().persons[_id]) ?? []
            ].forEach((person) => {
                if(!person) return;
                Object.values(person.txs)
                  .filter(tx => _isTxSatisfyFilter(tx, store.filter))
                  .forEach(tx => {
                    store.filter.filteredTxIds!.add(tx._id);
                  });
            });
          }

          monthCacheApi.setCacheMonthYear(storeApi.getState().monthYear);
        });
        timelineMapApi.persist(get().timelineMap);
      },
      setMonthData: (monthYear, monthData) => {
        set((store) => {
          store.monthYear = monthYear;
          store.persons = {};
          const persons = Object.values(monthData.persons); 
          persons.forEach((person) => (store.persons[person._id] = person));
          store.personIds = persons
            .sort((a, b) => a.index - b.index)
            .map((person) => ({ id: person._id, type: person.type }));
          store.monthlyNotes = monthData.monthlyNotes ?? ({notes: ""} as MonthlyNotes);
          store.timelineMap[monthYear] = timelineMapApi.createMonthMap(store.persons);
        });
        timelineMapApi.persist(get().timelineMap);
        monthCacheApi.cacheMonthData(monthYear, monthData);
        patchProcessing.setPrevState(storeApi.getState().getMonthData());
      },
      addPerson: (type) =>
        set((store) => {
          const id = ObjectId.getId();
          const index = Object.keys(store.persons).length;
          store.persons[id] = {
            _id: id,
            index: index,
            name: "",
            txs: {},
            version: ObjectId.getId(),
            txIds: [],
            month: store.monthYear,
            type: type,
          };
          store.personIds.push({ id, type });
        }),
      deletePerson: (id) => {
        set((store) => {
          Object.values(store.persons[id].txs).forEach((tx) => {
            timelineMapApi.removeTag(store.timelineMap, store.monthYear, tx.performedAt, tx._id);
          });
          // removing person
          delete store.persons[id];
          store.personIds = store.personIds.filter((person) => person.id != id);
          // syncing index from personIds with persons list
          store.personIds.forEach((person, index) => {
            if (store.persons[person.id].index != index) {
              store.persons[person.id].index = index;
            }
          });
        });
        timelineMapApi.persist(get().timelineMap);
      },
      updateName: (id, name) => {
        set((state) => {
          state.persons[id].name = name;
        });
      },
      updatePersonIndex: (id, index) => {
        set((store) => {
          // removing from old index
          store.personIds = store.personIds.filter((person) => person.id != id);
          // place to new index
          store.personIds.splice(index, 0, {
            id: id,
            type: store.persons[id].type,
          });
          // syncing index from personIds with persons list
          store.personIds.forEach((person, index) => {
            if (store.persons[person.id].index != index) {
              store.persons[person.id].index = index;
            }
          });
        });
      },
      copyPerson: (id) => {
        const textToCopy = personUtils.personToString(get().persons[id]);
        navigator.clipboard.writeText(textToCopy);
      },
      addExpense: (personId) => {
        set((store) => {
          const length = Object.keys(store.persons[personId].txs).length;
          const id = ObjectId.getId();
          store.persons[personId].txs[id] = { _id: id, index: length };
          const today = new Date();
          const isCurrentMonth =
            store.monthYear === utils.formatToMonthYear(today.getTime());
          const lastDayOfSelectedMonth = utils.getLastDayOfMonth(store.monthYear);
          const defaultDate =
            store.settings.defaultDateMode === "currentDate"
              ? Math.min(today.getDate(), lastDayOfSelectedMonth)
              : store.settings.defaultDateMode === "lastSelectedDate"
                ? store.lastManuallyEnteredDate
                : store.settings.defaultDateMode === "dynamic" && isCurrentMonth
                  ? today.getDate()
                  : undefined;
          if (defaultDate !== undefined) {
            store.persons[personId].txs[id].performedAt = defaultDate;
          }
          timelineMapApi.addTag(store.timelineMap, store.monthYear, defaultDate, id);
          store.persons[personId].txIds.push(id);
          store.filter.ignoreTxIds?.add(id);
        });
        timelineMapApi.persist(get().timelineMap);
      },
      deleteExpense: (id, personId) => {
        set((store) => {
          const person = store.persons[personId];
          const tx = person.txs[id];
          if (tx) timelineMapApi.removeTag(store.timelineMap, store.monthYear, tx.performedAt, id);
          // removing tx
          delete person.txs[id];
          person.txIds = person.txIds.filter((txId) => txId != id);
          // syncing index from txIds with txs list
          person.txIds.forEach((id, index) => (person.txs[id].index = index));
        });
        timelineMapApi.persist(get().timelineMap);
      },
      moveExpense: (id, fromPersonId, toPersonId) => {
        set((store) => {
          const sourcePerson = store.persons[fromPersonId];
          const targetPerson = store.persons[toPersonId];
          const tx = sourcePerson?.txs[id];
          if (
            !tx ||
            !targetPerson ||
            sourcePerson._id === targetPerson._id ||
            targetPerson.type === TxType.UpcomingExpense
          ) {
            return;
          }

          delete sourcePerson.txs[id];
          sourcePerson.txIds = sourcePerson.txIds.filter((txId) => txId !== id);
          sourcePerson.txIds.forEach((txId, index) => {
            sourcePerson.txs[txId].index = index;
          });

          targetPerson.txs[id] = {
            ...tx,
            index: targetPerson.txIds.length,
          };
          targetPerson.txIds.push(id);
          store.filter.ignoreTxIds?.add(id);
        });
      },
      updateExpense: (id: string, personId, updates) => {
        const oldDay = get().persons[personId].txs[id]?.performedAt;
        set((store) => {
          store.persons[personId].txs[id] = {
            ...store.persons[personId].txs[id],
            ...updates,
          };
          if (oldDay !== updates.performedAt) {
            timelineMapApi.updateTag(
              store.timelineMap,
              store.monthYear,
              oldDay,
              updates.performedAt,
              undefined,
              id
            );
          }
          store.filter.ignoreTxIds?.add(id);
        });
        if (oldDay !== updates.performedAt) timelineMapApi.persist(get().timelineMap);
      },
      updateExpenseIndex: (id, index, personId) => {
        set((store) => {
          const person = store.persons[personId];
          const performedAt = person.txs[id]?.performedAt;
          timelineMapApi.updateTag(
            store.timelineMap,
            store.monthYear,
            performedAt,
            performedAt,
            index,
            id
          );
          // removing from old index
          person.txIds = person.txIds.filter((txId) => txId != id);
          // adding to new index
          person.txIds.splice(index, 0, id);
          // syncing index from txIds with txs list
          person.txIds.forEach((id, index) => (person.txs[id].index = index));
        });
      },
      clear: () => {
        set((store) => {
          store.persons = {};
          store.personIds = [];
          store.monthlyNotes = { notes: "" } as MonthlyNotes;
        })
      },
      updateFilter: (filter) => {
        set((store) => {
          store.filter = { ...filter, ignoreTxIds: new Set() };

          if (!filter.startDay || !filter.endDay) return;

          const filteredTxIds = new Set<string>();
          Object.values(store.persons)
            .forEach(person => {
              Object.values(person.txs)
                .filter(tx => _isTxSatisfyFilter(tx, filter))
                .forEach(tx => {
                  filteredTxIds.add(tx._id);
                });
            });

          store.filter.filteredTxIds = filteredTxIds;
        })
      },
      /** used by middleware to delay debounce timer */
      delayDebounceTimer: () => {},
    };
  });

const useExpenseStore = create<ExpenseStore>(
  applyMiddleware({
    store: personStore,
    beforeMiddlware: (action) => {
      /** Represent actions which doesn't cause data change because of user. */
      const ignoreActions: (keyof ExpenseStore)[] = [
        "setMonthYear",
        "setMonthData",
        "getMonthData",
        "applyChanges",
        "copyPerson",
        "setConflicts",
        "setSyncState",
        "clear",
        "updateFilter",
        "updateSettings",
        "rememberManuallyEnteredDate"
      ];
      if (ignoreActions.includes(action as keyof ExpenseStore)) return;
      // delayDebounceTimer action - delay the timer only if user is working
      if ((action as keyof ExpenseStore) === "delayDebounceTimer") {
        if (!timer.isRunning()) return;
      }
      // delay save
      timer.startOrDelay();

      useExpenseStore.getState().setSyncState("unSync");
    },
  })
);

function setupDebounceTimer(): Timer {
  const timer = new Timer({
    debounceTime: 2000,
    thresholdTime: 20000,
    timeoutOnWindowBlur: true,
  });

  timer.stopEvent.subscribe(() => {
    console.info("scheduling patch processing");

    const nextState = useExpenseStore.getState().getMonthData();
    patchProcessing.processPatch(nextState, async (patch) => {
      if (utils.isPatchEmpty(patch)) return;
      console.log("processing patch: ", patch);
      await monthExpenseRepository.applyPatchesAndSync({ patch, isMonthChanged: false });
    });
  });

  return timer;
}

function _isTxSatisfyFilter(tx: Tx, filter: Filter) {
  return !tx.performedAt || (tx.performedAt >= filter.startDay! && tx.performedAt <= filter.endDay!); 
}


export { timer };

export default useExpenseStore;

if (mode === "default") {
  mountStoreDevtool("ExpenseStore", useExpenseStore);
}
