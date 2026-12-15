"use client";

import { useEffect, useState } from "react";
import {
  collection,
  collectionGroup,
  limit,
  onSnapshot,
  orderBy,
  query,
  type Query,
} from "firebase/firestore";
import { getFirebaseFirestore } from "@/lib/firebase/client";
import { useAdminDemo } from "@/components/admin-demo-mode";
import { snapshotErrorHandler } from "@/lib/firebase/snapshot-error";

export type AdminDataRow = Record<string, any> & { id: string };

type AdminCollectionOptions = {
  collectionGroup?: boolean;
  groupParentField?: string;
  sortField?: string;
  sortDirection?: "asc" | "desc";
  maxCount?: number;
};

export function useAdminCollection(
  collectionName: string,
  demoRows: readonly AdminDataRow[],
  options: AdminCollectionOptions = {},
) {
  const { demoMode } = useAdminDemo();
  const [rows, setRows] = useState<AdminDataRow[]>(() => (demoMode ? [...demoRows] : []));
  const {
    collectionGroup: isCollectionGroup,
    groupParentField,
    sortField,
    sortDirection,
    maxCount,
  } = options;

  useEffect(() => {
    if (demoMode) {
      setRows([...demoRows]);
      return;
    }

    const firestore = getFirebaseFirestore();
    let dataQuery: Query = isCollectionGroup
      ? collectionGroup(firestore, collectionName)
      : collection(firestore, collectionName);
    if (sortField) {
      dataQuery = query(dataQuery, orderBy(sortField, sortDirection ?? "desc"));
    }
    if (maxCount) {
      dataQuery = query(dataQuery, limit(maxCount));
    }

    return onSnapshot(
      dataQuery,
      (snapshot) => {
        setRows(
          snapshot.docs.map((document) => ({
            id: document.id,
            ...document.data(),
            ...(groupParentField ? { [groupParentField]: document.ref.parent.parent?.id } : {}),
          })),
        );
      },
      snapshotErrorHandler(
        "components/use-admin-collection.ts isCollectionGroup ? collectionGroup(firestore, collectionName) : collection(firestore, collectionName)",
      ),
    );
  }, [
    collectionName,
    demoMode,
    demoRows,
    groupParentField,
    isCollectionGroup,
    maxCount,
    sortDirection,
    sortField,
  ]);

  return rows;
}
