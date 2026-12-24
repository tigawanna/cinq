import { afterEach, expect, it } from "vite-plus/test";
import { addDays, atHour, monthHeading, daysBetween, formatDay, localToday } from "@/lib/calendar-date";

const zone = process.env.TZ;
afterEach(() => {
  if (zone === undefined) delete process.env.TZ;
  else process.env.TZ = zone;
});

it("today is the phone's date, not London's", () => {
  // The same moment: 22:30 on the 14th in London.
  const moment = new Date("2027-01-14T22:30:00Z");
  const today = (timeZone: string) => {
    process.env.TZ = timeZone;
    return localToday(moment);
  };
  expect(today("Africa/Nairobi")).toBe("2027-01-15");
  expect(today("Pacific/Kiritimati")).toBe("2027-01-15");
  expect(today("Europe/London")).toBe("2027-01-14");
  expect(today("America/Los_Angeles")).toBe("2027-01-14");
});

it("keeps a date the same date in every zone", () => {
  for (const timeZone of ["Africa/Nairobi", "Pacific/Pago_Pago", "Pacific/Kiritimati", "America/Sao_Paulo"]) {
    process.env.TZ = timeZone;
    expect(localToday(atHour("2027-01-09", 0))).toBe("2027-01-09");
    expect(formatDay("2027-01-09", "2027-01-05")).toBe("Saturday 9 Jan");
    expect(daysBetween("2027-01-31", "2027-02-01")).toBe(1);
  }
});

it("counts days over a change to summer time", () => {
  process.env.TZ = "Europe/Amsterdam";
  expect(addDays("2027-03-27", 1)).toBe("2027-03-28");
  expect(addDays("2027-03-27", 2)).toBe("2027-03-29");
  expect(daysBetween("2027-03-27", "2027-03-29")).toBe(2);
  expect(addDays("2027-12-31", 1)).toBe("2028-01-01");
});

it("names the month, with another year", () => {
  expect(monthHeading("2027-01-25", "2027-01-13")).toBe("January");
  expect(monthHeading("2028-01-25", "2027-01-13")).toBe("January 2028");
});
