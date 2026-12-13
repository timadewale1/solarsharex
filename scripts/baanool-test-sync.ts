import { initializeApp } from "firebase/app";
import {
  inMemoryPersistence,
  initializeAuth,
  signInWithEmailAndPassword,
  signOut,
} from "firebase/auth";
import { getFunctions, httpsCallable } from "firebase/functions";
import { chromium } from "playwright";
import { parseBaanoolDeviceText } from "../lib/iot/baanool-parser";

function requiredEnv(name: string) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing ${name}. Add it to the local .env.local file.`);
  return value;
}

async function main() {
  const baanoolEmail = requiredEnv("BAANOO_TEST_EMAIL");
  const baanoolPassword = requiredEnv("BAANOO_TEST_PASSWORD");
  const ownerEmail = requiredEnv("FIREBASE_TEST_EMAIL");
  const ownerPassword = requiredEnv("FIREBASE_TEST_PASSWORD");
  const firebaseConfig = {
    apiKey: requiredEnv("NEXT_PUBLIC_FIREBASE_API_KEY"),
    authDomain: requiredEnv("NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN"),
    projectId: requiredEnv("NEXT_PUBLIC_FIREBASE_PROJECT_ID"),
    storageBucket: requiredEnv("NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET"),
    messagingSenderId: requiredEnv("NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID"),
    appId: requiredEnv("NEXT_PUBLIC_FIREBASE_APP_ID"),
  };
  const region = process.env.NEXT_PUBLIC_FIREBASE_FUNCTIONS_REGION || "us-central1";
  const firebaseApp = initializeApp(firebaseConfig);
  const auth = initializeAuth(firebaseApp, { persistence: inMemoryPersistence });
  const browser = await chromium.launch({ headless: true });
  try {
    await signInWithEmailAndPassword(auth, ownerEmail, ownerPassword);
    const page = await browser.newPage();
    page.setDefaultTimeout(20_000);
    await page.goto("https://www.baanooliot.com/login", {
      waitUntil: "domcontentloaded",
      timeout: 60_000,
    });
    await page.getByPlaceholder("Please enter your account/email").fill(baanoolEmail);
    await page
      .getByPlaceholder("Please enter a password with 6~20 length characters")
      .fill(baanoolPassword);
    await page.getByRole("button", { name: /^Login$/i }).click();
    await page
      .getByText("my device", { exact: true })
      .waitFor({ state: "visible", timeout: 45_000 });

    const pump = page.getByRole("treeitem", { name: /Pump 1/ }).first();
    await pump.waitFor({ state: "visible", timeout: 45_000 });
    await pump.click({ force: true });
    await page.waitForTimeout(4_000);
    const pumpButton = page.getByRole("button", { name: "Pump 1" }).first();
    if (await pumpButton.count()) {
      await pumpButton.click({ force: true }).catch(() => undefined);
      await page.waitForTimeout(2_000);
    }
    let body = await page.locator("body").innerText();
    if (!/Device name:\s*Pump 1/i.test(body)) {
      await pump.click({ force: true }).catch(() => undefined);
      await page.waitForTimeout(5_000);
      body = await page.locator("body").innerText();
    }
    if (!/Device name:\s*Pump 1/i.test(body)) {
      throw new Error(
        "Pump 1 opened but the portal panel did not expose a device-details view. " +
          "Confirm the device is selected in the browser and the portal has no MFA/CAPTCHA step.",
      );
    }

    const telemetry = parseBaanoolDeviceText(body);
    const sync = httpsCallable(getFunctions(firebaseApp, region), "ingestBaanoolTestTelemetry");
    const result = await sync(telemetry);
    console.log(JSON.stringify({ device: "Pump 1", ...telemetry, synced: result.data }, null, 2));
  } finally {
    await browser.close();
    await signOut(auth);
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "BAANOO test sync failed.");
  process.exitCode = 1;
});
