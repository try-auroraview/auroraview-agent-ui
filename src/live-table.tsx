"use client";

import { memo, useMemo, useRef, useState } from "react";
import { AgentDataTable, type AgentTableColumn } from "./data-widgets.js";
import type { AgentLiveTableColumn, AgentLiveTableNode, AgentLiveTableRow, SetTableCellEvent } from "./live-workspace-types.js";

type CellEdit = Pick<SetTableCellEvent, "baseRevision" | "rowId" | "columnId" | "value">;

interface TableProps {
  node: AgentLiveTableNode;
  readRevision: () => number;
  onEdit?: (edit: CellEdit) => void;
  onSelect?: (row: AgentLiveTableRow) => void;
}

function CellEditor({ row, column, readRevision, onEdit }: Pick<TableProps, "readRevision" | "onEdit"> & {
  row: AgentLiveTableRow;
  column: AgentLiveTableColumn;
}) {
  const value = String(row[column.id] ?? "");
  const [draft, setDraft] = useState<string>();
  const started = useRef<{ revision: number; value: string } | null>(null);
  return <input className="av-live-cell" type={column.editor} step={column.editor === "number" ? "any" : undefined}
    aria-label={column.label + " · " + row.id} value={draft ?? value}
    onClick={event => event.stopPropagation()}
    onFocus={() => { started.current = { revision: readRevision(), value }; }}
    onChange={event => setDraft(event.currentTarget.value)}
    onKeyDown={event => {
      event.stopPropagation();
      if (event.nativeEvent.isComposing || event.keyCode === 229) return;
      if (event.key === "Escape") started.current = null;
      else if (event.key !== "Enter") return;
      event.preventDefault();
      event.currentTarget.blur();
    }}
    onBlur={event => {
      const before = started.current;
      started.current = null;
      setDraft(undefined);
      if (draft === undefined || !before || before.value === draft) return;
      const next = column.editor === "number" ? event.currentTarget.valueAsNumber : draft;
      if (typeof next === "number" && !Number.isFinite(next)) return;
      onEdit?.({ rowId: row.id, columnId: column.id, value: next, baseRevision: before.revision });
    }} />;
}

const rowId = (row: AgentLiveTableRow) => row.id;

/** A cell draft belongs to one focus interval. A remote revision cannot silently rebase it. */
export const LiveTable = memo(function LiveTable({ node, readRevision, onEdit, onSelect }: TableProps) {
  const columns = useMemo<AgentTableColumn<AgentLiveTableRow>[]>(() => node.columns.map(column => ({
    id: column.id,
    label: column.label,
    sortable: true,
    render: onEdit && column.editor && column.id !== "id"
      ? row => <CellEditor column={column} row={row} readRevision={readRevision} onEdit={onEdit} />
      : undefined,
  })), [node.columns, onEdit, readRevision]);
  return <AgentDataTable title={node.title} columns={columns} rows={node.rows} getRowId={rowId} searchable={node.searchable}
    selectedRowId={node.selectedRowId} onSelectRow={onSelect} />;
});
