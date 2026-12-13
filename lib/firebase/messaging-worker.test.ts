import { describe, expect, it } from "vitest";
import { GET } from "../../app/firebase-messaging-sw.js/route";

describe("Firebase messaging service worker configuration", () => {
  it("returns a worker initialized from the deployed Firebase client configuration", async () => {
    const config = {
      NEXT_PUBLIC_FIREBASE_API_KEY: "test-public-key",
      NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: "test-project.firebaseapp.com",
      NEXT_PUBLIC_FIREBASE_PROJECT_ID: "test-project",
      NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: "test-project.appspot.com",
      NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: "123456789",
      NEXT_PUBLIC_FIREBASE_APP_ID: "1:123456789:web:test-app",
    };
    const previous = Object.fromEntries(Object.keys(config).map((key) => [key, process.env[key]]));
    Object.assign(process.env, config);
    const response = await GET();
    const source = await response.text();

    expect(response.status).toBe(200);
    expect(source.includes('"apiKey":"test-public-key"')).toBe(true);
    expect(source.includes("messaging.onBackgroundMessage")).toBe(true);

    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  it("refuses to serve a worker when required Firebase config is absent", async () => {
    const previousKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
    delete process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
    const response = await GET();
    if (previousKey === undefined) delete process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
    else process.env.NEXT_PUBLIC_FIREBASE_API_KEY = previousKey;

    expect(response.status).toBe(503);
  });
});
