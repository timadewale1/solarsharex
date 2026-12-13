import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { getFunctions, type Functions } from "firebase/functions";
import { getFirestore, type Firestore } from "firebase/firestore";
import { getStorage, type FirebaseStorage } from "firebase/storage";
import { getAuth, type Auth } from "firebase/auth";

const config = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || "preview-api-key",
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || "preview.firebaseapp.com",
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "preview-project",
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || "preview-project.appspot.com",
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || "000000000000",
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || "1:000000000000:web:preview",
};

export function firebaseIsConfigured() {
  return Boolean(
    process.env.NEXT_PUBLIC_FIREBASE_API_KEY &&
    process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN &&
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID &&
    process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  );
}
export function getFirebaseApp(): FirebaseApp {
  // Allow the UI to render in local preview mode before Firebase credentials are supplied.
  // Auth/Firestore listeners will remain empty until a configured project is provided.
  return getApps().length ? getApp() : initializeApp(config as Required<typeof config>);
}
export function getFirebaseFunctions(): Functions {
  return getFunctions(
    getFirebaseApp(),
    process.env.NEXT_PUBLIC_FIREBASE_FUNCTIONS_REGION || "us-central1",
  );
}
export function getFirebaseFirestore(): Firestore {
  return getFirestore(getFirebaseApp());
}
export function getFirebaseStorage(): FirebaseStorage {
  return getStorage(getFirebaseApp());
}
export function getFirebaseAuth(): Auth {
  return getAuth(getFirebaseApp());
}
