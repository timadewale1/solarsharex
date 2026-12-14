import type { User } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { getFirebaseFirestore } from "@/lib/firebase/client";

export async function getFirebaseUserRole(
  user: Pick<User, "uid" | "getIdTokenResult">,
): Promise<string | undefined> {
  const token = await user.getIdTokenResult();
  if (typeof token.claims.role === "string") return token.claims.role;

  const profile = await getDoc(doc(getFirebaseFirestore(), "users", user.uid));
  if (!profile.exists()) return undefined;

  const role = profile.data()?.role;
  return typeof role === "string" ? role : undefined;
}
