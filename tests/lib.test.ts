import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "@/lib/password";
import { normalizePhone } from "@/lib/phone";
import { freeSlots } from "@/lib/slots";
import { addDays, dateKey, startOfWeek, timeKey, toInstant } from "@/lib/time";

describe("teléfonos argentinos", () => {
  it.each([
    ["11 2345-6789", "+5491123456789"],
    ["011 15 2345-6789", "+5491123456789"],
    ["+54 9 11 2345-6789", "+5491123456789"],
    ["5491123456789", "+5491123456789"],
    ["+54 11 2345 6789", "+5491123456789"],
    ["9 11 2345 6789", "+5491123456789"],
    ["0221 15 456-7890", "+5492214567890"],
    ["02920 15 45-6789", "+5492920456789"],
    ["+598 99 123 456", "+59899123456"],
  ])("%s → %s", (input, expected) => expect(normalizePhone(input)).toBe(expected));

  it.each(["", "abc", "4567-8901", "123"])("rechaza %j", (input) =>
    expect(normalizePhone(input)).toBeNull(),
  );
});

describe("fechas", () => {
  it("convierte entre hora local y UTC", () => {
    const instant = toInstant("2026-03-14", "23:30");
    expect(instant.toISOString()).toBe("2026-03-15T02:30:00.000Z");
    expect([dateKey(instant), timeKey(instant)]).toEqual(["2026-03-14", "23:30"]);
  });
  it("suma días y encuentra el lunes", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(startOfWeek("2027-01-03")).toBe("2026-12-28");
  });
});

describe("horarios libres", () => {
  const working = [
    { startTime: "09:00:00", endTime: "11:00:00" },
    { startTime: "15:00:00", endTime: "16:00:00" },
  ];
  it("descarta lo ocupado y lo que no entra en el rango", () => {
    expect(freeSlots({ working, busy: [{ start: 570, end: 600 }], duration: 30, step: 30 })).toEqual(
      ["09:00", "10:00", "10:30", "15:00", "15:30"],
    );
    expect(freeSlots({ working, busy: [], duration: 90, step: 30 })).toEqual(["09:00", "09:30"]);
  });
  it("no ofrece horarios que ya pasaron", () => {
    expect(freeSlots({ working, busy: [], duration: 30, step: 30, notBefore: 640 })).toEqual(["15:00", "15:30"]);
  });
});

it("verifica claves", async () => {
  const stored = await hashPassword("una clave larga");
  expect(await verifyPassword("una clave larga", stored)).toBe(true);
  expect(await verifyPassword("otra clave", stored)).toBe(false);
});
