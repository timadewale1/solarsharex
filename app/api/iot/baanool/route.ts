import chromium from "@sparticuz/chromium";
import { chromium as playwrightChromium, type BrowserContext } from "playwright-core";
import { NextResponse } from "next/server";
import { parseBaanoolDeviceText } from "@/lib/iot/baanool-parser";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

type BaanoolSession = {
  context: BrowserContext;
  expiresAt: number;
};

declare global {
  var __baanoolSession: BaanoolSession | undefined;
}

async function verifyFirebaseToken(token: string) {
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
  if (!apiKey) throw new Error("Firebase web configuration is unavailable.");
  const response = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ idToken: token }),
    },
  );
  if (!response.ok) throw new Error("Your login is invalid or expired.");
  const data = (await response.json()) as {
    users?: Array<{ localId: string; email?: string }>;
  };
  const user = data.users?.[0];
  if (!user?.localId) throw new Error("Your login is invalid or expired.");
  return user;
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function getSession() {
  const now = Date.now();
  if (globalThis.__baanoolSession && globalThis.__baanoolSession.expiresAt > now) {
    return globalThis.__baanoolSession.context;
  }
  if (globalThis.__baanoolSession) {
    await globalThis.__baanoolSession.context.close().catch(() => undefined);
  }

  const email = process.env.BAANOO_TEST_EMAIL;
  const password = process.env.BAANOO_TEST_PASSWORD;
  if (!email || !password) {
    throw new Error("BAANOO portal test credentials are not configured.");
  }

  const browser =
    process.env.VERCEL === "1" || process.platform === "linux"
      ? await playwrightChromium.launch({
          args: chromium.args,
          executablePath: await chromium.executablePath(),
          headless: true,
        })
      : await playwrightChromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto("https://www.baanooliot.com/login", {
    waitUntil: "domcontentloaded",
    timeout: 60_000,
  });
  await page.getByPlaceholder("Please enter your account/email").fill(email);
  await page.getByPlaceholder("Please enter a password with 6~20 length characters").fill(password);
  await page.getByRole("button", { name: /^Login$/i }).click();
  await page.getByText("my device", { exact: true }).waitFor({ state: "visible", timeout: 45_000 });

  globalThis.__baanoolSession = {
    context,
    expiresAt: now + 12 * 60 * 60 * 1000,
  };
  return context;
}

async function readDevice(equipmentName: string) {
  const context = await getSession();
  const page =
    context.pages().find((candidate) => candidate.url().includes("baanooliot.com")) ??
    (await context.newPage());
  await page.bringToFront();
  await page.goto("https://www.baanooliot.com/", {
    waitUntil: "domcontentloaded",
    timeout: 60_000,
  });
  const pump = page
    .getByRole("treeitem", { name: new RegExp(escapeRegExp(equipmentName), "i") })
    .first();
  await pump.waitFor({ state: "visible", timeout: 45_000 });
  await pump.click({ force: true });
  await page.waitForTimeout(4_000);

  const button = page
    .getByRole("button", { name: new RegExp(`^${escapeRegExp(equipmentName)}(?:\\s|$)`, "i") })
    .first();
  if ((await button.count()) > 0) {
    await button.click({ force: true }).catch(() => undefined);
    await page.waitForTimeout(2_000);
  }

  const body = await page.locator("body").innerText();
  return parseBaanoolDeviceText(body, equipmentName);
}

export async function POST(request: Request) {
  try {
    const authorization = request.headers.get("authorization");
    const token = authorization?.replace(/^Bearer\s+/i, "");
    if (!token) return NextResponse.json({ error: "Sign in is required." }, { status: 401 });
    await verifyFirebaseToken(token);

    const body = (await request.json()) as {
      action?: "login" | "connect" | "refresh";
      equipmentName?: string;
    };
    if (body.action === "login") {
      await getSession();
      return NextResponse.json({ connected: true, expiresInHours: 12 });
    }
    if (body.action !== "connect" && body.action !== "refresh") {
      return NextResponse.json({ error: "Invalid IoT action." }, { status: 400 });
    }
    const equipmentName = body.equipmentName?.trim();
    if (!equipmentName) {
      return NextResponse.json({ error: "Equipment name is required." }, { status: 400 });
    }
    const telemetry = await readDevice(equipmentName);
    return NextResponse.json({ telemetry });
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Unable to connect to the IoT device.",
      },
      { status: 502 },
    );
  }
}
