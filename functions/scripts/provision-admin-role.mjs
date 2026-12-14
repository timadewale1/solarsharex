import { applicationDefault, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { fileURLToPath } from "node:url";

const targetUid = "YWJudb0jaTbA7D586QaUsfD9gBG2";
const targetProject = "solarsharex";

export function parseOptions(args) {
  let projectId;
  let apply = false;

  for (let index = 0; index < args.length; index += 1) {
    if (args[index] === "--project") {
      projectId = args[index + 1];
      index += 1;
    } else if (args[index] === "--apply") {
      apply = true;
    } else {
      throw new Error(`Unknown option: ${args[index]}`);
    }
  }

  if (!projectId) throw new Error("Pass --project solarsharex explicitly.");
  if (projectId !== targetProject)
    throw new Error("This operation only targets Firebase project solarsharex.");

  return { projectId, apply };
}

function roleValue(value) {
  return typeof value === "string" ? value : null;
}

async function main() {
  const options = parseOptions(process.argv.slice(2));
  const app = initializeApp(
    {
      credential: applicationDefault(),
      projectId: options.projectId,
    },
    "admin-role-provisioner",
  );
  const auth = getAuth(app);
  const firestore = getFirestore(app);
  const profileRef = firestore.doc(`users/${targetUid}`);
  const workspaceRef = firestore.doc(`users/${targetUid}/preferences/workspace`);

  const [user, profile, workspace] = await Promise.all([
    auth.getUser(targetUid),
    profileRef.get(),
    workspaceRef.get(),
  ]);
  if (!profile.exists) throw new Error("Target user profile is missing; refusing to create it.");

  console.log(
    JSON.stringify(
      {
        projectId: options.projectId,
        uid: targetUid,
        mode: options.apply ? "apply" : "read-only",
        authRole: roleValue(user.customClaims?.role),
        profileRole: roleValue(profile.data()?.role),
        workspaceRole: roleValue(workspace.data()?.role),
      },
      null,
      2,
    ),
  );

  if (!options.apply) return;

  await auth.setCustomUserClaims(targetUid, {
    ...user.customClaims,
    role: "admin",
  });

  try {
    const batch = firestore.batch();
    batch.set(
      profileRef,
      { role: "admin", updatedAt: FieldValue.serverTimestamp() },
      { merge: true },
    );
    batch.set(
      workspaceRef,
      { role: "admin", updatedAt: FieldValue.serverTimestamp() },
      { merge: true },
    );
    await batch.commit();
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Unknown Firestore error.";
    throw new Error(
      `The admin claim was set, but Firestore role updates failed. Rerun after resolving the error. ${detail}`,
    );
  }

  console.log("Admin role claim, profile role, and workspace preference role updated.");
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : "Admin role provisioning failed.");
    process.exitCode = 1;
  });
}
