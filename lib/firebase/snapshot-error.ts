import type { FirestoreError } from "firebase/firestore";

export function snapshotErrorHandler(listenerLabel: string): (error: FirestoreError) => void {
  return (error) => {
    console.error(`[Firestore listener: ${listenerLabel}] failed`, error);
  };
}
