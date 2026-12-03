// Author(s): Sophia Koshy  
// Start date: 2026-12-1
// Last updated: 2026-12-1
// P5: MVP
// Purpose: tests the date range, nature of call counts, ambulance times, provider times, and patient traffic count

// import { describe, it, expect } from "vitest";
// import {
//   ReportService,
//   InvalidDateRangeError,
//   type AmbulanceRunRecord,
//   type ChartNatureOfCallRecord,
//   type ClinicVisitRecord,
//   type DateRange,
// } from "../src/services/ReportService.js"

// // "Now" is fixed so the default range is predictable: Sat 2026-11-28, noon UTC.
// const NOW = new Date("2026-11-28T12:00:00Z");
// const d = (iso: string) => new Date(iso);

// /** Builds a service with in-memory fake repositories and records the range each one was asked for. */
// function makeService(
//   data: {
//     charts?: ChartNatureOfCallRecord[];
//     runs?: AmbulanceRunRecord[];
//     visits?: ClinicVisitRecord[];
//   } = {},
// ) {
//   const ranges: { chart?: DateRange; ambulance?: DateRange; clinic?: DateRange } = {};
//   const service = new ReportService(
//     {
//       findNatureOfCallByDateRange: async (r) => {
//         ranges.chart = r;
//         return data.charts ?? [];
//       },
//     },
//     {
//       findRunsByDateRange: async (r) => {
//         ranges.ambulance = r;
//         return data.runs ?? [];
//       },
//     },
//     {
//       findVisitsByIntakeRange: async (r) => {
//         ranges.clinic = r;
//         return data.visits ?? [];
//       },
//     },
//     () => NOW,
//   );
//   return { service, ranges };
// }

// describe("date range handling", () => {
//   it("defaults to the last 7 days, including today", async () => {
//     const { service, ranges } = makeService();
//     const report = await service.getDashboard();

//     expect(report.range.start).toBe("2026-11-22T00:00:00.000Z");
//     expect(report.range.end).toBe("2026-11-29T00:00:00.000Z"); // exclusive
//     expect(ranges.chart?.from.toISOString()).toBe("2026-11-22T00:00:00.000Z");
//     expect(report.patientTraffic.byDay).toHaveLength(7);
//   });

//   it("passes the same range to every repository", async () => {
//     const { service, ranges } = makeService();
//     await service.getDashboard({ startDate: "2026-11-01", endDate: "2026-11-10" });

//     for (const r of [ranges.chart, ranges.ambulance, ranges.clinic]) {
//       expect(r?.from.toISOString()).toBe("2026-11-01T00:00:00.000Z");
//       expect(r?.to.toISOString()).toBe("2026-11-11T00:00:00.000Z");
//     }
//   });

//   it("treats the end date as inclusive", async () => {
//     const { service } = makeService();
//     const report = await service.getPatientTraffic({ startDate: "2026-11-10", endDate: "2026-11-10" });
//     expect(report.byDay.map((x) => x.date)).toEqual(["2026-11-10"]);
//   });

//   it("rejects a start date after the end date", async () => {
//     const { service } = makeService();
//     await expect(service.getDashboard({ startDate: "2026-11-10", endDate: "2026-11-01" })).rejects.toThrow(
//       InvalidDateRangeError,
//     );
//   });

//   it("rejects ranges longer than 366 days", async () => {
//     const { service } = makeService();
//     await expect(service.getDashboard({ startDate: "2025-01-01", endDate: "2026-11-28" })).rejects.toThrow(
//       InvalidDateRangeError,
//     );
//   });

//   it("rejects invalid dates", async () => {
//     const { service } = makeService();
//     await expect(service.getDashboard({ startDate: "not-a-date" })).rejects.toThrow(InvalidDateRangeError);
//   });
// });

// describe("nature of call", () => {
//   it("counts calls per nature, sorted highest first", async () => {
//     const { service } = makeService({
//       charts: [
//         { natureOfCall: "Fall" },
//         { natureOfCall: "Chest pain" },
//         { natureOfCall: "Fall" },
//         { natureOfCall: "Fall" },
//         { natureOfCall: "Chest pain" },
//         { natureOfCall: "Burn" },
//       ],
//     });
//     const report = await service.getNatureOfCallCounts();

//     expect(report.chart.labels).toEqual(["Fall", "Chest pain", "Burn"]);
//     expect(report.chart.values).toEqual([3, 2, 1]);
//     expect(report.total).toBe(6);
//   });

//   it("groups blank and null values as Unspecified", async () => {
//     const { service } = makeService({
//       charts: [{ natureOfCall: null }, { natureOfCall: "   " }, { natureOfCall: "Fall" }],
//     });
//     const report = await service.getNatureOfCallCounts();

//     expect(report.chart.labels).toEqual(["Unspecified", "Fall"]);
//     expect(report.chart.values).toEqual([2, 1]);
//   });

//   it("returns empty data when there are no charts", async () => {
//     const { service } = makeService();
//     const report = await service.getNatureOfCallCounts();
//     expect(report.chart).toEqual({ labels: [], values: [] });
//     expect(report.total).toBe(0);
//   });
// });

// describe("ambulance average times", () => {
//   const run = (offsets: (number | null)[]): AmbulanceRunRecord => {
//     const t = (m: number | null) => (m === null ? null : new Date(d("2026-11-27T10:00:00Z").getTime() + m * 60_000));
//     return {
//       dispatchedAt: t(offsets[0]),
//       enrouteAt: t(offsets[1]),
//       arriveSceneAt: t(offsets[2]),
//       patientContactAt: t(offsets[3]),
//       departSceneAt: t(offsets[4]),
//     };
//   };

//   it("averages each phase across runs", async () => {
//     const { service } = makeService({
//       runs: [
//         run([0, 2, 12, 14, 30]), // 2, 10, 2, 16
//         run([0, 4, 18, 22, 40]), // 4, 14, 4, 18
//       ],
//     });
//     const report = await service.getAmbulanceAverageTimes();

//     expect(report.chart.values).toEqual([3, 12, 3, 17]);
//     expect(report.totalRuns).toBe(2);
//   });

//   it("skips missing or out-of-order timestamps and reports sample sizes", async () => {
//     const { service } = makeService({
//       runs: [
//         run([0, 2, 12, 14, 30]),
//         run([null, 5, 15, 16, 20]), // no dispatch time: first phase skipped
//         run([0, 10, 5, 6, 9]), // arrive before enroute: that phase skipped
//       ],
//     });
//     const report = await service.getAmbulanceAverageTimes();

//     expect(report.sampleSizes["Dispatched to Enroute"]).toBe(2);
//     expect(report.sampleSizes["Enroute to Arrive"]).toBe(2);
//     expect(report.totalRuns).toBe(3);
//   });

//   it("returns zeros, not NaN, when nothing can be averaged", async () => {
//     const { service } = makeService({ runs: [] });
//     const report = await service.getAmbulanceAverageTimes();
//     expect(report.chart.values).toEqual([0, 0, 0, 0]);
//   });
// });

// describe("average provider time", () => {
//   it("averages check-in to end of visit per day and leaves gaps as null", async () => {
//     const { service } = makeService({
//       visits: [
//         { intakeTime: d("2026-11-27T09:00:00Z"), dischargeTime: d("2026-11-27T10:00:00Z"), reasonForVisit: "a" }, // 60
//         { intakeTime: d("2026-11-27T11:00:00Z"), dischargeTime: d("2026-11-27T13:00:00Z"), reasonForVisit: "b" }, // 120
//         { intakeTime: d("2026-11-28T09:00:00Z"), dischargeTime: d("2026-11-28T09:30:00Z"), reasonForVisit: "c" }, // 30
//       ],
//     });
//     const report = await service.getAverageProviderTime();
//     const byDate = Object.fromEntries(report.chart.points.map((p) => [p.date, p]));

//     expect(byDate["2026-11-27"].value).toBe(90);
//     expect(byDate["2026-11-27"].count).toBe(2);
//     expect(byDate["2026-11-28"].value).toBe(30);
//     expect(byDate["2026-11-22"].value).toBeNull();
//     expect(report.overallAverageMinutes).toBe(70);
//     expect(report.completedVisits).toBe(3);
//   });

//   it("ignores visits with no discharge time", async () => {
//     const { service } = makeService({
//       visits: [{ intakeTime: d("2026-11-28T09:00:00Z"), dischargeTime: null, reasonForVisit: null }],
//     });
//     const report = await service.getAverageProviderTime();
//     expect(report.completedVisits).toBe(0);
//     expect(report.overallAverageMinutes).toBeNull();
//   });
// });

// describe("patient traffic", () => {
//   it("returns the total and a count for every day in range, including empty days", async () => {
//     const { service } = makeService({
//       visits: [
//         { intakeTime: d("2026-11-26T09:00:00Z"), dischargeTime: null, reasonForVisit: null },
//         { intakeTime: d("2026-11-26T15:00:00Z"), dischargeTime: null, reasonForVisit: null },
//         { intakeTime: d("2026-11-28T08:00:00Z"), dischargeTime: null, reasonForVisit: null },
//       ],
//     });
//     const report = await service.getPatientTraffic();

//     expect(report.total).toBe(3);
//     expect(report.byDay).toHaveLength(7);
//     expect(report.byDay.find((x) => x.date === "2026-11-26")?.count).toBe(2);
//     expect(report.byDay.find((x) => x.date === "2026-11-27")?.count).toBe(0);
//   });
// });

import { describe, it, expect } from "vitest";
import {
  ReportService,
  createReportService,
  InvalidDateRangeError,
  type AmbulanceRunRecord,
  type ChartNatureOfCallRecord,
  type ClinicVisitRecord,
  type DateRange,
  type LinePoint,
} from "../src/services/ReportService.js";

// "Now" is fixed so the default range is predictable: Sat 2026-11-28, noon UTC.
const NOW = new Date("2026-11-28T12:00:00Z");
const d = (iso: string) => new Date(iso);

/** Builds a service with in-memory fake repositories and records the range each one was asked for. */
function makeService(
  data: {
    charts?: ChartNatureOfCallRecord[];
    runs?: AmbulanceRunRecord[];
    visits?: ClinicVisitRecord[];
  } = {},
) {
  const ranges: { chart?: DateRange; ambulance?: DateRange; clinic?: DateRange } = {};
  const service = new ReportService(
    {
      findNatureOfCallByDateRange: async (r: DateRange) => {
        ranges.chart = r;
        return data.charts ?? [];
      },
      findAmbulanceRunsByDateRange: async (r: DateRange) => {
        ranges.ambulance = r;
        return data.runs ?? [];
      },
      findClinicVisitsByDateRange: async (r: DateRange) => {
        ranges.clinic = r;
        return data.visits ?? [];
      },
    },
    () => NOW,
  );
  return { service, ranges };
}

describe("date range handling", () => {
  it("defaults to the last 7 days, including today", async () => {
    const { service, ranges } = makeService();
    const report = await service.getDashboard();

    expect(report.range.start).toBe("2026-11-22T00:00:00.000Z");
    expect(report.range.end).toBe("2026-11-29T00:00:00.000Z"); // exclusive
    expect(ranges.chart?.from.toISOString()).toBe("2026-11-22T00:00:00.000Z");
    expect(report.patientTraffic.byDay).toHaveLength(7);
  });

  it("passes the same range to every repository", async () => {
    const { service, ranges } = makeService();
    await service.getDashboard({ startDate: "2026-11-01", endDate: "2026-11-10" });

    for (const r of [ranges.chart, ranges.ambulance, ranges.clinic]) {
      expect(r?.from.toISOString()).toBe("2026-11-01T00:00:00.000Z");
      expect(r?.to.toISOString()).toBe("2026-11-11T00:00:00.000Z");
    }
  });

  it("treats the end date as inclusive", async () => {
    const { service } = makeService();
    const report = await service.getPatientTraffic({ startDate: "2026-11-10", endDate: "2026-11-10" });
    expect(report.byDay.map((x: { date: string }) => x.date)).toEqual(["2026-11-10"]);
  });

  it("rejects a start date after the end date", async () => {
    const { service } = makeService();
    await expect(service.getDashboard({ startDate: "2026-11-10", endDate: "2026-11-01" })).rejects.toThrow(
      InvalidDateRangeError,
    );
  });

  it("rejects ranges longer than 366 days", async () => {
    const { service } = makeService();
    await expect(service.getDashboard({ startDate: "2025-01-01", endDate: "2026-11-28" })).rejects.toThrow(
      InvalidDateRangeError,
    );
  });

  it("rejects invalid dates", async () => {
    const { service } = makeService();
    await expect(service.getDashboard({ startDate: "not-a-date" })).rejects.toThrow(InvalidDateRangeError);
  });
});

describe("nature of call", () => {
  it("counts calls per nature, sorted highest first", async () => {
    const { service } = makeService({
      charts: [
        { natureOfCall: "Fall" },
        { natureOfCall: "Chest pain" },
        { natureOfCall: "Fall" },
        { natureOfCall: "Fall" },
        { natureOfCall: "Chest pain" },
        { natureOfCall: "Burn" },
      ],
    });
    const report = await service.getNatureOfCallCounts();

    expect(report.chart.labels).toEqual(["Fall", "Chest pain", "Burn"]);
    expect(report.chart.values).toEqual([3, 2, 1]);
    expect(report.total).toBe(6);
  });

  it("groups blank and null values as Unspecified", async () => {
    const { service } = makeService({
      charts: [{ natureOfCall: null }, { natureOfCall: "   " }, { natureOfCall: "Fall" }],
    });
    const report = await service.getNatureOfCallCounts();

    expect(report.chart.labels).toEqual(["Unspecified", "Fall"]);
    expect(report.chart.values).toEqual([2, 1]);
  });

  it("returns empty data when there are no charts", async () => {
    const { service } = makeService();
    const report = await service.getNatureOfCallCounts();
    expect(report.chart).toEqual({ labels: [], values: [] });
    expect(report.total).toBe(0);
  });
});

describe("ambulance average times", () => {
  const run = (offsets: (number | null)[]): AmbulanceRunRecord => {
    const t = (m: number | null) => (m === null ? null : new Date(d("2026-11-27T10:00:00Z").getTime() + m * 60_000));
    return {
      dispatchedAt: t(offsets[0]),
      enrouteAt: t(offsets[1]),
      arriveSceneAt: t(offsets[2]),
      patientContactAt: t(offsets[3]),
      departSceneAt: t(offsets[4]),
    };
  };

  it("averages each phase across runs", async () => {
    const { service } = makeService({
      runs: [
        run([0, 2, 12, 14, 30]), // 2, 10, 2, 16
        run([0, 4, 18, 22, 40]), // 4, 14, 4, 18
      ],
    });
    const report = await service.getAmbulanceAverageTimes();

    expect(report.chart.values).toEqual([3, 12, 3, 17]);
    expect(report.totalRuns).toBe(2);
  });

  it("skips missing or out-of-order timestamps and reports sample sizes", async () => {
    const { service } = makeService({
      runs: [
        run([0, 2, 12, 14, 30]),
        run([null, 5, 15, 16, 20]), // no dispatch time: first phase skipped
        run([0, 10, 5, 6, 9]), // arrive before enroute: that phase skipped
      ],
    });
    const report = await service.getAmbulanceAverageTimes();

    expect(report.sampleSizes["Dispatched to Enroute"]).toBe(2);
    expect(report.sampleSizes["Enroute to Arrive"]).toBe(2);
    expect(report.totalRuns).toBe(3);
  });

  it("returns zeros, not NaN, when nothing can be averaged", async () => {
    const { service } = makeService({ runs: [] });
    const report = await service.getAmbulanceAverageTimes();
    expect(report.chart.values).toEqual([0, 0, 0, 0]);
  });
});

describe("average provider time", () => {
  it("averages check-in to end of visit per day and leaves gaps as null", async () => {
    const { service } = makeService({
      visits: [
        { intakeTime: d("2026-11-27T09:00:00Z"), dischargeTime: d("2026-11-27T10:00:00Z"), reasonForVisit: "a" }, // 60
        { intakeTime: d("2026-11-27T11:00:00Z"), dischargeTime: d("2026-11-27T13:00:00Z"), reasonForVisit: "b" }, // 120
        { intakeTime: d("2026-11-28T09:00:00Z"), dischargeTime: d("2026-11-28T09:30:00Z"), reasonForVisit: "c" }, // 30
      ],
    });
    const report = await service.getAverageProviderTime();
    const byDate = Object.fromEntries(report.chart.points.map((p: LinePoint) => [p.date, p]));

    expect(byDate["2026-11-27"].value).toBe(90);
    expect(byDate["2026-11-27"].count).toBe(2);
    expect(byDate["2026-11-28"].value).toBe(30);
    expect(byDate["2026-11-22"].value).toBeNull();
    expect(report.overallAverageMinutes).toBe(70);
    expect(report.completedVisits).toBe(3);
  });

  it("ignores visits with no discharge time", async () => {
    const { service } = makeService({
      visits: [{ intakeTime: d("2026-11-28T09:00:00Z"), dischargeTime: null, reasonForVisit: null }],
    });
    const report = await service.getAverageProviderTime();
    expect(report.completedVisits).toBe(0);
    expect(report.overallAverageMinutes).toBeNull();
  });
});

describe("patient traffic", () => {
  it("returns the total and a count for every day in range, including empty days", async () => {
    const { service } = makeService({
      visits: [
        { intakeTime: d("2026-11-26T09:00:00Z"), dischargeTime: null, reasonForVisit: null },
        { intakeTime: d("2026-11-26T15:00:00Z"), dischargeTime: null, reasonForVisit: null },
        { intakeTime: d("2026-11-28T08:00:00Z"), dischargeTime: null, reasonForVisit: null },
      ],
    });
    const report = await service.getPatientTraffic();

    expect(report.total).toBe(3);
    expect(report.byDay).toHaveLength(7);
    expect(report.byDay.find((x: { date: string }) => x.date === "2026-11-26")?.count).toBe(2);
    expect(report.byDay.find((x: { date: string }) => x.date === "2026-11-27")?.count).toBe(0);
  });
});

describe("createReportService", () => {
  it("builds a working service from the chart repository", async () => {
    const service = createReportService({
      chartRepository: {
        findNatureOfCallByDateRange: async () => [{ natureOfCall: "Fall" }],
        findAmbulanceRunsByDateRange: async () => [],
        findClinicVisitsByDateRange: async () => [],
      },
      now: () => NOW,
    });

    const report = await service.getNatureOfCallCounts();

    expect(service instanceof ReportService).toBe(true);
    expect(report.chart.labels).toEqual(["Fall"]);
    expect(report.range.start).toBe("2026-11-22T00:00:00.000Z");
  });
});