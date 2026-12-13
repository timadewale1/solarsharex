"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { adminListRecords, type AdminCollection } from "@/lib/admin-actions";

export function useAdminPage<T>(
  collection: AdminCollection,
  options: {
    demoMode: boolean;
    filters?: Record<string, string | number | boolean>;
    search?: string;
    searchField?: string;
    pageSize?: number;
  },
) {
  const [records, setRecords] = useState<T[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [cursor, setCursor] = useState<string | undefined>();
  const [cursorHistory, setCursorHistory] = useState<Array<string | undefined>>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const requestId = useRef(0);
  const filtersKey = JSON.stringify(options.filters ?? {});

  useEffect(() => {
    setCursor(undefined);
    setCursorHistory([]);
  }, [collection, options.search, options.searchField, filtersKey]);

  useEffect(() => {
    const request = ++requestId.current;
    if (options.demoMode) {
      setRecords([]);
      setNextCursor(null);
      setLoading(false);
      setError("");
      return;
    }
    setLoading(true);
    setError("");
    void adminListRecords({
      collection,
      pageSize: options.pageSize ?? 25,
      filters: JSON.parse(filtersKey) as Record<string, string | number | boolean>,
      search: options.search ?? "",
      ...(options.search ? { searchField: options.searchField } : {}),
      ...(cursor ? { cursor } : {}),
    })
      .then((result) => {
        if (request !== requestId.current) return;
        setRecords(result.records as T[]);
        setNextCursor(result.nextCursor);
      })
      .catch((cause: unknown) => {
        if (request !== requestId.current) return;
        setError(cause instanceof Error ? cause.message : "Could not load admin records.");
        setRecords([]);
        setNextCursor(null);
      })
      .finally(() => {
        if (request === requestId.current) setLoading(false);
      });
    return () => {
      requestId.current += 1;
    };
  }, [
    collection,
    cursor,
    filtersKey,
    options.demoMode,
    options.pageSize,
    options.search,
    options.searchField,
  ]);

  const goNext = useCallback(() => {
    if (!nextCursor) return;
    setCursorHistory((history) => [...history, cursor]);
    setCursor(nextCursor);
  }, [cursor, nextCursor]);

  const goPrevious = useCallback(() => {
    if (!cursorHistory.length) return;
    setCursor(cursorHistory[cursorHistory.length - 1]);
    setCursorHistory(cursorHistory.slice(0, -1));
  }, [cursorHistory]);

  return {
    records,
    loading,
    error,
    hasNext: Boolean(nextCursor),
    hasPrevious: cursorHistory.length > 0,
    goNext,
    goPrevious,
  };
}
