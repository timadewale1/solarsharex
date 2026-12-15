// @vitest-environment node

import { readFileSync } from "node:fs";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
  collection,
  collectionGroup,
  doc,
  getDocs,
  query,
  setDoc,
  where,
} from "firebase/firestore";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

const projectId = "demo-solarsharex-rules-test";
const messageAuthorId = "message-author";
let testEnvironment: RulesTestEnvironment;

beforeAll(async () => {
  testEnvironment = await initializeTestEnvironment({
    projectId,
    firestore: {
      rules: readFileSync(new URL("../../firestore.rules", import.meta.url), "utf8"),
    },
  });
});

beforeEach(async () => {
  await testEnvironment.clearFirestore();
  await testEnvironment.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, "operatorInvitations/invitation-1"), {
      ownerId: "invitation-owner",
      operatorId: "invitation-operator",
      status: "accepted",
    });
    await setDoc(doc(db, "operatorInvitations/invitation-1/messages/message-1"), {
      senderId: messageAuthorId,
      body: "Test message",
    });
  });
});

afterAll(async () => {
  await testEnvironment.cleanup();
});

describe("operator invitation message rules", () => {
  it("allows admins to query messages by sender across collection groups", async () => {
    const db = testEnvironment.authenticatedContext("admin-user", { role: "admin" }).firestore();
    const messages = await assertSucceeds(
      getDocs(query(collectionGroup(db, "messages"), where("senderId", "==", messageAuthorId))),
    );

    expect(messages.docs.map((message) => message.ref.path)).toEqual([
      "operatorInvitations/invitation-1/messages/message-1",
    ]);
  });

  it("denies non-participants access to invitation messages", async () => {
    const db = testEnvironment
      .authenticatedContext("unrelated-user", { role: "asset_owner" })
      .firestore();

    await assertFails(
      getDocs(query(collectionGroup(db, "messages"), where("senderId", "==", messageAuthorId))),
    );
  });

  it("allows accepted invitation participants to read their messages", async () => {
    const db = testEnvironment
      .authenticatedContext("invitation-owner", { role: "asset_owner" })
      .firestore();
    const messages = await assertSucceeds(
      getDocs(collection(db, "operatorInvitations/invitation-1/messages")),
    );

    expect(messages.size).toBe(1);
  });
});
