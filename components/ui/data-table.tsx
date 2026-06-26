"use client";

import { motion } from "motion/react";
import type { ReactNode } from "react";

import { EmptyState } from "./empty-state";
import { Skeleton } from "./skeleton";

export type DataTableColumn<T> = {
  key: string;
  header: string;
  align?: "left" | "right" | "center";
  render: (row: T) => ReactNode;
  width?: string;
  /** Add tabular-nums to the cell. Default false. */
  numeric?: boolean;
};

export type DataTableProps<T> = {
  rows: T[];
  columns: DataTableColumn<T>[];
  rowKey: (row: T) => string;
  empty?: ReactNode;
  loading?: boolean;
  onRowClick?: (row: T) => void;
  /** Stagger row entrance animation. Default true. */
  animate?: boolean;
  className?: string;
};

const ALIGN: Record<NonNullable<DataTableColumn<unknown>["align"]>, string> = {
  left: "text-left",
  right: "text-right",
  center: "text-center",
};

/**
 * Generic typed table. Shares header styling with the rest of the app.
 *
 * Example:
 *   const columns: DataTableColumn<AdminTransaction>[] = [
 *     { key: "ref", header: "Reference", render: t => t.reference },
 *     { key: "amt", header: "Amount", align: "right", numeric: true,
 *       render: t => formatRWF(t.amount) },
 *   ];
 *   <DataTable rows={txs} columns={columns} rowKey={t => t.id} loading={isLoading} />
 */
export function DataTable<T>({
  rows,
  columns,
  rowKey,
  empty,
  loading,
  onRowClick,
  animate = true,
  className = "",
}: DataTableProps<T>) {
  return (
    <div className={`overflow-x-auto ${className}`}>
      <table className="w-full text-sm">
        <thead>
          <tr className="bg-bg-elevated/40 border-b border-border">
            {columns.map((c) => (
              <th
                key={c.key}
                scope="col"
                style={c.width ? { width: c.width } : undefined}
                className={`px-4 py-2.5 text-[11px] font-bold uppercase tracking-wider text-text-muted ${ALIGN[c.align ?? "left"]}`}
              >
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {loading
            ? Array.from({ length: 4 }).map((_, i) => (
                <tr key={`sk-${i}`} className="border-b border-border/60">
                  {columns.map((c) => (
                    <td key={c.key} className="px-4 py-3">
                      <Skeleton className="h-3 rounded w-3/4" />
                    </td>
                  ))}
                </tr>
              ))
            : rows.length === 0
              ? null
              : rows.map((row, i) => {
                  const key = rowKey(row);
                  const content = columns.map((c) => (
                    <td
                      key={c.key}
                      className={`px-4 py-3 text-text-secondary ${ALIGN[c.align ?? "left"]} ${
                        c.numeric ? "num-tabular" : ""
                      }`}
                    >
                      {c.render(row)}
                    </td>
                  ));
                  if (animate) {
                    return (
                      <motion.tr
                        key={key}
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{
                          duration: 0.22,
                          delay: Math.min(0.25, i * 0.02),
                          ease: [0.22, 1, 0.36, 1],
                        }}
                        onClick={onRowClick ? () => onRowClick(row) : undefined}
                        className={`border-b border-border/60 transition-colors hover:bg-surface ${
                          onRowClick ? "cursor-pointer" : ""
                        }`}
                      >
                        {content}
                      </motion.tr>
                    );
                  }
                  return (
                    <tr
                      key={key}
                      onClick={onRowClick ? () => onRowClick(row) : undefined}
                      className={`border-b border-border/60 transition-colors hover:bg-surface ${
                        onRowClick ? "cursor-pointer" : ""
                      }`}
                    >
                      {content}
                    </tr>
                  );
                })}
        </tbody>
      </table>

      {!loading && rows.length === 0 && (
        <div className="py-2">
          {empty ?? <EmptyState title="Nothing to show" description="No rows match the current filters." />}
        </div>
      )}
    </div>
  );
}
