"use client";

import { useDeferredValue, useEffect, useState, type ReactNode } from "react";

export type AdminListFilter = {
  field: string;
  label: string;
  options: Array<{ label: string; value: string }>;
};

type AdminDataListProps<Row extends Record<string, unknown>> = {
  rows: Row[];
  searchFields: Array<keyof Row | ((row: Row) => unknown)>;
  filters?: AdminListFilter[];
  pageSize?: number;
  emptyMessage: string;
  children: (rows: Row[]) => ReactNode;
};

export function AdminDataList<Row extends Record<string, unknown>>({
  rows,
  searchFields,
  filters = [],
  pageSize = 12,
  emptyMessage,
  children,
}: AdminDataListProps<Row>) {
  const [search, setSearch] = useState("");
  const [selectedFilters, setSelectedFilters] = useState<Record<string, string>>({});
  const [page, setPage] = useState(1);
  const deferredSearch = useDeferredValue(search.trim().toLowerCase());

  const filteredRows = rows.filter((row) => {
    const matchesSearch =
      !deferredSearch ||
      searchFields.some((field) => {
        const value = typeof field === "function" ? field(row) : row[field];
        return String(value ?? "")
          .toLowerCase()
          .includes(deferredSearch);
      });
    const matchesFilters = filters.every((filter) => {
      const selected = selectedFilters[filter.field];
      return !selected || String(row[filter.field] ?? "") === selected;
    });
    return matchesSearch && matchesFilters;
  });
  const pageCount = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const visibleRows = filteredRows.slice((page - 1) * pageSize, page * pageSize);

  useEffect(() => {
    setPage((current) => Math.min(current, pageCount));
  }, [pageCount]);

  function updateFilter(field: string, value: string) {
    setSelectedFilters((current) => ({ ...current, [field]: value }));
    setPage(1);
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-col gap-3 border border-[#dce6dc] bg-[#eef5ed] p-4 sm:flex-row sm:items-end">
        <label className="min-w-0 flex-1 text-xs font-bold text-[#435247]">
          Search records
          <input
            type="search"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
            placeholder="Search names, email, or details"
            className="mt-1.5 w-full border border-[#c9d8ca] bg-white px-3 py-2.5 text-sm font-normal text-[#14241c] outline-none focus:border-[#2d8242] focus:ring-2 focus:ring-[#2d8242]/15"
          />
        </label>
        {filters.map((filter) => (
          <label key={filter.field} className="text-xs font-bold text-[#435247]">
            {filter.label}
            <select
              value={selectedFilters[filter.field] ?? ""}
              onChange={(event) => updateFilter(filter.field, event.target.value)}
              className="mt-1.5 block min-w-40 border border-[#c9d8ca] bg-white px-3 py-2.5 text-xs font-semibold text-[#14241c]"
            >
              <option value="">All</option>
              {filter.options.map((option) => (
                <option value={option.value} key={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
      <p aria-live="polite" className="text-xs text-[var(--muted)]">
        {filteredRows.length
          ? `Showing ${(page - 1) * pageSize + 1}-${Math.min(page * pageSize, filteredRows.length)} of ${filteredRows.length}`
          : `${emptyMessage} 0 records`}
      </p>
      {filteredRows.length ? (
        children(visibleRows)
      ) : (
        <p className="border border-dashed border-[var(--line)] bg-white p-8 text-center text-sm text-[var(--muted)]">
          {search || Object.values(selectedFilters).some(Boolean)
            ? "No records match the current search and filters."
            : emptyMessage}
        </p>
      )}
      {filteredRows.length > pageSize && (
        <nav aria-label="List pagination" className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setPage((current) => Math.max(1, current - 1))}
            disabled={page === 1}
            className="border border-[#c9d8ca] bg-white px-3 py-2 text-xs font-bold text-[#173c2b] disabled:opacity-40"
          >
            Previous
          </button>
          <p className="text-xs font-semibold text-[var(--muted)]">
            Page {page} of {pageCount}
          </p>
          <button
            type="button"
            onClick={() => setPage((current) => Math.min(pageCount, current + 1))}
            disabled={page === pageCount}
            className="border border-[#c9d8ca] bg-white px-3 py-2 text-xs font-bold text-[#173c2b] disabled:opacity-40"
          >
            Next
          </button>
        </nav>
      )}
    </section>
  );
}
