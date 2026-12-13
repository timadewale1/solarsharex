import { describe, expect, it } from "vitest";
import {
  ADMIN_COLLECTIONS,
  decodeAdminCursor,
  encodeAdminCursor,
  isAdminCursorPath,
  parseAdminListInput,
} from "./admin-queries";

describe("parseAdminListInput", () => {
  it("accepts only named admin collections and bounded page sizes", () => {
    expect(
      parseAdminListInput({
        collection: "payments",
        pageSize: 25,
        filters: { status: "paid" },
      }),
    ).toEqual({
      collection: "payments",
      pageSize: 25,
      filters: { status: "paid" },
      search: "",
      searchField: null,
      cursor: null,
    });
    expect(() => parseAdminListInput({ collection: "../../payments" })).toThrow(
      "Unsupported admin collection.",
    );
    expect(() => parseAdminListInput({ collection: "payments", pageSize: 100 })).toThrow(
      "Page size must be from 1 to 50.",
    );
  });

  it("validates filters, search fields, and cursor shape against the collection", () => {
    expect(() =>
      parseAdminListInput({
        collection: "payments",
        filters: { secretField: "x" },
      }),
    ).toThrow("Unsupported filter for payments.");
    expect(() =>
      parseAdminListInput({
        collection: "payments",
        search: "x",
        searchField: "amountKobo",
      }),
    ).toThrow("Unsupported search field for payments.");
    expect(() =>
      parseAdminListInput({
        collection: "payments",
        search: "x",
        searchField: "__id__",
      }),
    ).toThrow("Unsupported search field for payments.");
    expect(() => parseAdminListInput({ collection: "payments", cursor: "not-a-cursor!" })).toThrow(
      "Invalid page cursor.",
    );
  });

  it("does not allow ID fields in admin searches", () => {
    for (const [collection, definition] of Object.entries(ADMIN_COLLECTIONS)) {
      expect(
        definition.searchFields.every((field) => !/(^__id__$|id$)/i.test(field)),
        collection,
      ).toBe(true);
      expect(
        definition.filterFields.every((field) => !/id$/i.test(field)),
        collection,
      ).toBe(true);
    }
  });

  it("encodes stable cursors and restricts cursor paths to the requested collection", () => {
    const path = "payments/payment-1";
    expect(decodeAdminCursor(encodeAdminCursor(path))).toBe(path);
    expect(isAdminCursorPath("payments", path)).toBe(true);
    expect(isAdminCursorPath("payments", "users/user-1")).toBe(false);
    expect(isAdminCursorPath("workLogs", "equipment/equipment-1/workLogs/log-1")).toBe(true);
    expect(isAdminCursorPath("workLogs", "payments/payment-1")).toBe(false);
  });
});
