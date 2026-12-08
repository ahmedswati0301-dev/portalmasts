import { useEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent } from "react";
import { CheckCircle2, FileSpreadsheet, Plus, RotateCcw, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  dailyTaskSheetsQueryKey,
  useCreateDailyTaskSheet,
  useDailyTaskSheets,
  useDeleteDailyTaskSheet,
  useSaveDailyTaskSheet,
} from "@/hooks/use-data";
import { useQueryClient } from "@tanstack/react-query";
import { subscribeToDailyTaskSheetsRealtime } from "@/services/dailyTaskSheets";
import type { DailyTaskSheet } from "@/types";
import {
  DEFAULT_SHEET_COLUMNS,
  DEFAULT_SHEET_ROWS,
  getCellAddress,
  getColumnLabel,
  MAX_CELL_LENGTH,
  MAX_SHEET_COLUMNS,
  MAX_SHEET_ROWS,
  parseCellAddress,
  parseClipboardCells,
} from "./dailyTaskSpreadsheetUtils";

type Props = {
  companyId: string | undefined;
  userId: string | undefined;
};

type SheetDraft = Pick<DailyTaskSheet, "name" | "rowCount" | "columnCount" | "cells"> & {
  baseUpdatedAt: string;
};

const EMPTY_SHEETS: DailyTaskSheet[] = [];

function toDraft(sheet: DailyTaskSheet): SheetDraft {
  return {
    name: sheet.name,
    rowCount: sheet.rowCount,
    columnCount: sheet.columnCount,
    cells: sheet.cells,
    baseUpdatedAt: sheet.updatedAt,
  };
}

function haveSameCells(left: Record<string, string>, right: Record<string, string>) {
  const leftKeys = Object.keys(left);
  if (leftKeys.length !== Object.keys(right).length) return false;
  return leftKeys.every((key) => left[key] === right[key]);
}

function isDirty(sheet: DailyTaskSheet, draft: SheetDraft | undefined) {
  return Boolean(
    draft &&
    (draft.name !== sheet.name ||
      draft.rowCount !== sheet.rowCount ||
      draft.columnCount !== sheet.columnCount ||
      !haveSameCells(draft.cells, sheet.cells)),
  );
}

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

function isSheetMigrationMissing(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  return /daily_task_sheets.*(schema cache|does not exist|not found)|could not find.*daily_task_sheets/i.test(
    message,
  );
}

export function DailyTaskSpreadsheet({ companyId, userId }: Props) {
  const queryClient = useQueryClient();
  const gridRef = useRef<HTMLDivElement>(null);
  const sheetsQuery = useDailyTaskSheets(companyId);
  const createSheet = useCreateDailyTaskSheet(companyId ?? "");
  const saveSheet = useSaveDailyTaskSheet(companyId ?? "");
  const deleteSheet = useDeleteDailyTaskSheet(companyId ?? "");
  const sheets = sheetsQuery.data ?? EMPTY_SHEETS;
  const [activeSheetId, setActiveSheetId] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, SheetDraft>>({});
  const [selectedAddress, setSelectedAddress] = useState("A1");
  const [renamingSheetId, setRenamingSheetId] = useState<string | null>(null);
  const [sheetToDelete, setSheetToDelete] = useState<DailyTaskSheet | null>(null);

  const activeSheet = sheets.find((sheet) => sheet.id === activeSheetId) ?? sheets[0] ?? null;
  const activeDraft = activeSheet ? (drafts[activeSheet.id] ?? toDraft(activeSheet)) : null;
  const activeIsDirty = activeSheet ? isDirty(activeSheet, drafts[activeSheet.id]) : false;
  const dirtySheetCount = sheets.filter((sheet) => isDirty(sheet, drafts[sheet.id])).length;
  const selectedCell = activeDraft?.cells[selectedAddress] ?? "";

  useEffect(() => {
    if (sheets.length === 0) {
      if (activeSheetId) setActiveSheetId(null);
      return;
    }
    if (!activeSheetId || !sheets.some((sheet) => sheet.id === activeSheetId)) {
      setActiveSheetId(sheets[0].id);
    }
  }, [activeSheetId, sheets]);

  useEffect(() => {
    if (!companyId || !userId) return;
    let hasShownRealtimeError = false;
    const channel = subscribeToDailyTaskSheetsRealtime(
      companyId,
      userId,
      () => {
        void queryClient.invalidateQueries({ queryKey: dailyTaskSheetsQueryKey(companyId) });
      },
      (status) => {
        if ((status === "CHANNEL_ERROR" || status === "TIMED_OUT") && !hasShownRealtimeError) {
          toast.error(
            "Live spreadsheet sync is unavailable. You can still save and refresh the sheet.",
          );
          hasShownRealtimeError = true;
        } else if (status === "SUBSCRIBED") {
          hasShownRealtimeError = false;
        }
      },
    );
    return () => {
      void channel.unsubscribe();
    };
  }, [companyId, queryClient, userId]);

  const updateDraft = (sheet: DailyTaskSheet, update: (draft: SheetDraft) => SheetDraft) => {
    setDrafts((current) => ({
      ...current,
      [sheet.id]: update(current[sheet.id] ?? toDraft(sheet)),
    }));
  };

  const updateCell = (address: string, value: string) => {
    if (!activeSheet) return;
    updateDraft(activeSheet, (draft) => {
      const cells = { ...draft.cells };
      if (value) cells[address] = value;
      else delete cells[address];
      return { ...draft, cells };
    });
  };

  const createNewSheet = () => {
    let index = sheets.length + 1;
    while (sheets.some((sheet) => sheet.name === `Sheet ${index}`)) index += 1;
    const position = sheets.reduce((highest, sheet) => Math.max(highest, sheet.position), -1) + 1;
    createSheet.mutate(
      { name: `Sheet ${index}`, position },
      {
        onSuccess: (sheet) => {
          setActiveSheetId(sheet.id);
          setSelectedAddress("A1");
          toast.success("New sheet added to the team workbook.");
        },
        onError: (error) => toast.error(errorMessage(error, "A new sheet could not be created.")),
      },
    );
  };

  const saveActiveSheet = () => {
    if (!activeSheet || !activeDraft || !activeIsDirty || saveSheet.isPending) return;
    const name = activeDraft.name.trim();
    if (!name) {
      toast.error("Enter a name for this sheet before saving.");
      return;
    }
    saveSheet.mutate(
      {
        sheet: { ...activeSheet, ...activeDraft, name },
        expectedUpdatedAt: activeDraft.baseUpdatedAt,
      },
      {
        onSuccess: () => {
          setDrafts((current) => {
            const next = { ...current };
            delete next[activeSheet.id];
            return next;
          });
          setRenamingSheetId(null);
          toast.success("Changes saved to the team sheet.");
        },
        onError: (error) => {
          toast.error(errorMessage(error, "This sheet could not be saved."));
          void sheetsQuery.refetch();
        },
      },
    );
  };

  const discardActiveChanges = () => {
    if (!activeSheet) return;
    setDrafts((current) => {
      const next = { ...current };
      delete next[activeSheet.id];
      return next;
    });
    setRenamingSheetId(null);
  };

  const confirmDeleteSheet = () => {
    if (!sheetToDelete) return;
    const deletedId = sheetToDelete.id;
    deleteSheet.mutate(deletedId, {
      onSuccess: () => {
        setDrafts((current) => {
          const next = { ...current };
          delete next[deletedId];
          return next;
        });
        setActiveSheetId(sheets.find((sheet) => sheet.id !== deletedId)?.id ?? null);
        setSheetToDelete(null);
        toast.success("Sheet deleted.");
      },
      onError: (error) => toast.error(errorMessage(error, "The sheet could not be deleted.")),
    });
  };

  const focusCell = (row: number, column: number) => {
    const address = getCellAddress(row, column);
    setSelectedAddress(address);
    gridRef.current
      ?.querySelector<HTMLInputElement>(`[data-spreadsheet-cell="${address}"]`)
      ?.focus();
  };

  const handleCellKeyDown = (event: KeyboardEvent<HTMLInputElement>, address: string) => {
    const position = parseCellAddress(address);
    if (!position || !activeDraft) return;

    let row = position.row;
    let column = position.column;
    const input = event.currentTarget;
    const atStart = input.selectionStart === 0 && input.selectionEnd === 0;
    const atEnd =
      input.selectionStart === input.value.length && input.selectionEnd === input.value.length;
    if (event.key === "Enter" || (event.key === "ArrowDown" && atEnd)) row += 1;
    else if (event.key === "ArrowUp" && atStart) row -= 1;
    else if (event.key === "ArrowLeft" && atStart) column -= 1;
    else if (event.key === "ArrowRight" && atEnd) column += 1;
    else if (event.key === "Tab") {
      event.preventDefault();
      const step = event.shiftKey ? -1 : 1;
      const linear = position.row * activeDraft.columnCount + position.column + step;
      if (linear >= 0 && linear < activeDraft.rowCount * activeDraft.columnCount) {
        focusCell(Math.floor(linear / activeDraft.columnCount), linear % activeDraft.columnCount);
      }
      return;
    } else {
      return;
    }

    if (row >= 0 && row < activeDraft.rowCount && column >= 0 && column < activeDraft.columnCount) {
      event.preventDefault();
      focusCell(row, column);
    }
  };

  const handleCellPaste = (event: ClipboardEvent<HTMLInputElement>, address: string) => {
    const pasted = event.clipboardData.getData("text/plain");
    if (!pasted.includes("\t") && !pasted.includes("\n") && !pasted.includes("\r")) return;
    const start = parseCellAddress(address);
    if (!start || !activeSheet || !activeDraft) return;
    const matrix = parseClipboardCells(pasted);
    const rowCount = start.row + matrix.length;
    const columnCount = start.column + Math.max(...matrix.map((row) => row.length));
    if (rowCount > MAX_SHEET_ROWS || columnCount > MAX_SHEET_COLUMNS) {
      event.preventDefault();
      toast.error(
        `Pasted data exceeds the limit of ${MAX_SHEET_ROWS} rows or ${MAX_SHEET_COLUMNS} columns.`,
      );
      return;
    }
    if (matrix.some((row) => row.some((value) => value.length > MAX_CELL_LENGTH))) {
      event.preventDefault();
      toast.error(
        `Each spreadsheet cell is limited to ${MAX_CELL_LENGTH.toLocaleString()} characters.`,
      );
      return;
    }

    event.preventDefault();
    updateDraft(activeSheet, (draft) => {
      const cells = { ...draft.cells };
      matrix.forEach((row, rowOffset) => {
        row.forEach((value, columnOffset) => {
          const key = getCellAddress(start.row + rowOffset, start.column + columnOffset);
          if (value) cells[key] = value;
          else delete cells[key];
        });
      });
      return {
        ...draft,
        cells,
        rowCount: Math.max(draft.rowCount, rowCount),
        columnCount: Math.max(draft.columnCount, columnCount),
      };
    });
    setSelectedAddress(address);
  };

  const renderSheetTabs = () => (
    <div className="flex min-w-0 items-center gap-1 overflow-x-auto border-t border-slate-200 bg-[#f8f9fa] px-3 py-2">
      {sheets.map((sheet) => {
        const selected = sheet.id === activeSheet?.id;
        const draft = drafts[sheet.id];
        const label = draft?.name ?? sheet.name;
        const dirty = isDirty(sheet, draft);
        return (
          <div
            key={sheet.id}
            className={`group flex shrink-0 items-center rounded-t-md border px-2 ${
              selected
                ? "border-slate-200 border-b-white bg-white text-emerald-800 shadow-sm"
                : "border-transparent text-slate-600 hover:bg-white/70"
            }`}
          >
            {renamingSheetId === sheet.id && selected ? (
              <Input
                aria-label="Sheet name"
                autoFocus
                maxLength={64}
                value={label}
                onChange={(event) =>
                  updateDraft(sheet, (current) => ({
                    ...current,
                    name: event.target.value,
                  }))
                }
                onBlur={() => setRenamingSheetId(null)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    setRenamingSheetId(null);
                  } else if (event.key === "Escape") {
                    setRenamingSheetId(null);
                  }
                }}
                className="h-8 w-32 border-emerald-500 px-2 text-sm shadow-none focus-visible:ring-1"
              />
            ) : (
              <button
                type="button"
                onClick={() => {
                  setActiveSheetId(sheet.id);
                  setRenamingSheetId(null);
                }}
                onDoubleClick={() => {
                  setActiveSheetId(sheet.id);
                  setRenamingSheetId(sheet.id);
                }}
                className={`flex h-9 items-center gap-2 px-2 text-sm font-medium ${
                  selected ? "text-emerald-800" : "text-slate-600"
                }`}
                title="Double-click to rename"
              >
                {label}
                {dirty && <span className="size-1.5 rounded-full bg-amber-500" />}
              </button>
            )}
          </div>
        );
      })}
      <Button
        type="button"
        size="icon"
        variant="ghost"
        aria-label="Add sheet"
        title="Add sheet"
        disabled={!companyId || createSheet.isPending}
        onClick={createNewSheet}
        className="size-8 shrink-0 rounded-full text-slate-600 hover:bg-white hover:text-emerald-700"
      >
        <Plus className="size-4" />
      </Button>
      <span className="ml-auto hidden shrink-0 px-2 text-[11px] text-slate-400 sm:inline">
        {dirtySheetCount > 0
          ? `${dirtySheetCount} unsaved sheet${dirtySheetCount === 1 ? "" : "s"}`
          : "Shared with your team"}
      </span>
    </div>
  );

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_12px_34px_-24px_rgba(15,23,42,0.55)]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3">
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-lg bg-[#0f9d58] text-white shadow-sm">
            <FileSpreadsheet className="size-5" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-bold text-slate-900">Team spreadsheet</h3>
              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-700">
                Shared workbook
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Enter anything in the cells. Changes stay here until you save them.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
            {!activeSheet ? (
              "No sheet created"
            ) : activeIsDirty ? (
              <>
                <span className="size-2 rounded-full bg-amber-500" />
                Unsaved changes
              </>
            ) : (
              <>
                <CheckCircle2 className="size-4 text-emerald-600" />
                Saved to team
              </>
            )}
          </span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={!activeIsDirty || saveSheet.isPending}
            onClick={discardActiveChanges}
            className="h-9 rounded-lg border-slate-200 bg-white"
          >
            <RotateCcw className="size-4" /> Discard
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={!activeIsDirty || saveSheet.isPending}
            onClick={saveActiveSheet}
            className="h-9 rounded-lg bg-[#188038] text-white hover:bg-[#137333]"
          >
            <Save className="size-4" /> {saveSheet.isPending ? "Saving…" : "Save"}
          </Button>
          {activeSheet && (
            <Button
              type="button"
              size="icon"
              variant="outline"
              aria-label={`Delete ${activeSheet.name}`}
              title="Delete sheet"
              disabled={deleteSheet.isPending}
              onClick={() => setSheetToDelete(activeSheet)}
              className="size-9 rounded-lg border-slate-200 text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
            >
              <Trash2 className="size-4" />
            </Button>
          )}
        </div>
      </div>

      {sheetsQuery.isPending ? (
        <div className="px-5 py-16 text-center text-sm text-slate-500">Loading team workbook…</div>
      ) : sheetsQuery.isError ? (
        <div className="space-y-3 px-5 py-12 text-center">
          <p role="alert" className="text-sm font-medium text-rose-700">
            {isSheetMigrationMissing(sheetsQuery.error)
              ? "The team spreadsheet database setup is missing."
              : errorMessage(sheetsQuery.error, "The team workbook could not be loaded.")}
          </p>
          {isSheetMigrationMissing(sheetsQuery.error) && (
            <p className="text-xs text-slate-500">
              Apply the approved 20261208193300_daily_task_sheets.sql migration, then retry.
            </p>
          )}
          <Button
            type="button"
            variant="outline"
            onClick={() => void sheetsQuery.refetch()}
            disabled={sheetsQuery.isFetching}
          >
            Refresh workbook
          </Button>
        </div>
      ) : !activeSheet || !activeDraft ? (
        <div className="px-5 py-16 text-center">
          <span className="mx-auto grid size-12 place-items-center rounded-xl bg-emerald-50 text-emerald-700">
            <FileSpreadsheet className="size-6" />
          </span>
          <h4 className="mt-4 text-base font-semibold text-slate-900">Your team sheet is ready</h4>
          <p className="mt-1 text-sm text-slate-500">
            Add a sheet, enter your daily work, then save it for the team.
          </p>
          <Button
            type="button"
            disabled={!companyId || createSheet.isPending}
            onClick={createNewSheet}
            className="mt-4 bg-[#188038] text-white hover:bg-[#137333]"
          >
            <Plus className="size-4" /> Create first sheet
          </Button>
        </div>
      ) : (
        <>
          <div className="flex items-center gap-2 border-b border-slate-200 bg-[#f8f9fa] px-3 py-2">
            <span className="min-w-14 rounded border border-slate-300 bg-white px-2 py-1 text-center text-xs font-semibold text-slate-600">
              {selectedAddress}
            </span>
            <span className="px-1 text-sm font-semibold italic text-slate-400">fx</span>
            <Input
              aria-label={`Value of ${selectedAddress}`}
              maxLength={MAX_CELL_LENGTH}
              value={selectedCell}
              onChange={(event) => updateCell(selectedAddress, event.target.value)}
              className="h-8 rounded border-slate-300 bg-white text-sm shadow-none focus-visible:ring-1 focus-visible:ring-emerald-500"
            />
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={sheetsQuery.isFetching}
              onClick={() => void sheetsQuery.refetch()}
              className="h-8 shrink-0 border-slate-300 bg-white px-2.5 text-xs"
            >
              Refresh
            </Button>
          </div>

          <div ref={gridRef} className="max-h-[68vh] overflow-auto bg-white">
            <table className="w-max min-w-full border-separate border-spacing-0 text-[13px]">
              <thead className="sticky top-0 z-20">
                <tr>
                  <th className="sticky left-0 z-30 h-7 w-12 border-b border-r border-slate-300 bg-[#f1f3f4]" />
                  {Array.from({ length: activeDraft.columnCount }, (_, column) => (
                    <th
                      key={column}
                      className="h-7 w-32 min-w-32 border-b border-r border-slate-300 bg-[#f1f3f4] text-center text-[11px] font-medium text-slate-600"
                    >
                      {getColumnLabel(column)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: activeDraft.rowCount }, (_, row) => (
                  <tr key={row}>
                    <th className="sticky left-0 z-10 h-9 w-12 border-b border-r border-slate-300 bg-[#f8f9fa] text-center text-[11px] font-medium text-slate-600">
                      {row + 1}
                    </th>
                    {Array.from({ length: activeDraft.columnCount }, (_, column) => {
                      const address = getCellAddress(row, column);
                      return (
                        <td
                          key={address}
                          className="h-9 w-32 min-w-32 border-b border-r border-slate-200 p-0 focus-within:relative focus-within:z-[1] focus-within:outline focus-within:outline-2 focus-within:-outline-offset-2 focus-within:outline-blue-500"
                        >
                          <input
                            aria-label={`Cell ${address}`}
                            data-spreadsheet-cell={address}
                            maxLength={MAX_CELL_LENGTH}
                            value={activeDraft.cells[address] ?? ""}
                            onFocus={() => setSelectedAddress(address)}
                            onChange={(event) => updateCell(address, event.target.value)}
                            onKeyDown={(event) => handleCellKeyDown(event, address)}
                            onPaste={(event) => handleCellPaste(event, address)}
                            className="h-[35px] w-full bg-transparent px-2 text-sm text-slate-800 outline-none"
                          />
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 bg-[#f8f9fa] px-3 py-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={activeDraft.rowCount >= MAX_SHEET_ROWS}
              onClick={() =>
                updateDraft(activeSheet, (draft) => ({
                  ...draft,
                  rowCount: Math.min(MAX_SHEET_ROWS, draft.rowCount + DEFAULT_SHEET_ROWS),
                }))
              }
              className="h-8 border-slate-300 bg-white text-xs"
            >
              <Plus className="size-3.5" /> Add rows
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={activeDraft.columnCount >= MAX_SHEET_COLUMNS}
              onClick={() =>
                updateDraft(activeSheet, (draft) => ({
                  ...draft,
                  columnCount: Math.min(MAX_SHEET_COLUMNS, draft.columnCount + 5),
                }))
              }
              className="h-8 border-slate-300 bg-white text-xs"
            >
              <Plus className="size-3.5" /> Add columns
            </Button>
            <span className="ml-auto text-[11px] text-slate-400">
              Double-click a tab to rename it
            </span>
          </div>
        </>
      )}

      {renderSheetTabs()}

      <AlertDialog
        open={Boolean(sheetToDelete)}
        onOpenChange={(open) => {
          if (!open) setSheetToDelete(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this sheet?</AlertDialogTitle>
            <AlertDialogDescription>
              “{sheetToDelete?.name}” and its saved cells will be permanently removed for the whole
              team.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteSheet.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleteSheet.isPending}
              onClick={(event) => {
                event.preventDefault();
                confirmDeleteSheet();
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleteSheet.isPending ? "Deleting…" : "Delete sheet"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
