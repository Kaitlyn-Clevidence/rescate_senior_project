// Author(s): Sophia Koshy
// Start date: 2026-12-1
// Last updated: 2026-12-1
// P5: MVP
// Purpose: Main dashboard view for insights

//NatureOfCall, PatientAverageTime, TotalTraffic, AmbulanceAverageTime, copy.ts, api,ts

// import { useCallback, useEffect, useMemo, useState } from "react";
// // import dayjs, { Dayjs } from "dayjs";
// import dayjs, { type Dayjs } from "dayjs";
// import "dayjs/locale/es";
// import { Alert, Box, Button, Container, MenuItem, Stack, TextField, Typography } from "@mui/material";
// import { DatePicker } from "@mui/x-date-pickers/DatePicker";
// import { LocalizationProvider } from "@mui/x-date-pickers/LocalizationProvider";
// import { AdapterDayjs } from "@mui/x-date-pickers/AdapterDayjs";

// // import { ApiError, DashboardReport, getDashboard } from "./api";
// // import { copy, DEFAULT_LANGUAGE, Language, LANGUAGES } from "./copy";
// import { ApiError, getDashboard, type DashboardReport } from "./api";
// import { copy, DEFAULT_LANGUAGE, LANGUAGES, type Language } from "./copy";

// import { NatureOfCall } from "./NatureOfCall";
// import { AmbulanceAverageTime } from "./AmbulanceAverageTime";
// import { PatientAverageTime } from "./PatientAverageTime";
// import { TotalTraffic } from "./TotalTraffic";



// const DATE_FORMAT = "YYYY-MM-DD";
// const MAX_RANGE_DAYS = 366; // matches the backend limit

// /** Default filter: today and the 6 days before it (last 7 days). */
// function defaultRange(): { start: Dayjs; end: Dayjs } {
//   const end = dayjs().startOf("day");
//   return { start: end.subtract(6, "day"), end };
// }

// export default function Dashboard() {
//   const [language, setLanguage] = useState<Language>(DEFAULT_LANGUAGE);
//   const [{ start, end }, setRange] = useState(defaultRange);
//   const [report, setReport] = useState<DashboardReport | undefined>();
//   const [loading, setLoading] = useState(true);
//   const [error, setError] = useState<ApiError | Error | null>(null);
//   const [reloadKey, setReloadKey] = useState(0);

//   const t = copy[language];
//   const locale = language; // "en" | "es" are valid BCP-47 tags for Intl

//   const rangeInvalid = useMemo(
//     () => start.isAfter(end, "day") || end.diff(start, "day") + 1 > MAX_RANGE_DAYS,
//     [start, end],
//   );

//   // One request per range change. A newer request cancels the older one,
//   // so a slow earlier response can never overwrite newer data.
//   useEffect(() => {
//     if (rangeInvalid) return;
//     const controller = new AbortController();
//     setLoading(true);
//     setError(null);

//     getDashboard({ startDate: start.format(DATE_FORMAT), endDate: end.format(DATE_FORMAT) }, controller.signal)
//       .then((data) => {
//         setReport(data);
//         setLoading(false);
//       })
//       .catch((err: Error) => {
//         if (err.name === "AbortError") return;
//         setError(err);
//         setLoading(false);
//       });

//     return () => controller.abort();
//   }, [start, end, rangeInvalid, reloadKey]);

//   const reset = useCallback(() => setRange(defaultRange()), []);

//   const errorMessage = rangeInvalid
//     ? t.errors.invalidRange
//     : error instanceof ApiError
//       ? error.kind === "network"
//         ? t.errors.network
//         : error.kind === "invalid-range"
//           ? t.errors.invalidRange
//           : t.errors.generic
//       : error
//         ? t.errors.generic
//         : null;

//   return (
//     <LocalizationProvider dateAdapter={AdapterDayjs} adapterLocale={language}>
//       <Container maxWidth="xl" sx={{ py: 3 }}>
//         <Stack direction={{ xs: "column", md: "row" }} justifyContent="space-between" spacing={2} sx={{ mb: 2 }}>
//           <Box>
//             <Typography variant="h4" component="h1">
//               {t.title}
//             </Typography>
//             <Typography color="text.secondary">{t.subtitle}</Typography>
//           </Box>

//           <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
//             <DatePicker
//               label={t.filters.from}
//               value={start}
//               maxDate={end}
//               onChange={(v) => v && setRange((r) => ({ ...r, start: v.startOf("day") }))}
//               slotProps={{ textField: { size: "small" } }}
//             />
//             <DatePicker
//               label={t.filters.to}
//               value={end}
//               minDate={start}
//               onChange={(v) => v && setRange((r) => ({ ...r, end: v.startOf("day") }))}
//               slotProps={{ textField: { size: "small" } }}
//             />
//             <Button variant="text" onClick={reset}>
//               {t.filters.reset}
//             </Button>
//             <TextField
//               select
//               size="small"
//               label={t.language.label}
//               value={language}
//               onChange={(e) => setLanguage(e.target.value as Language)}
//               sx={{ minWidth: 120 }}
//             >
//               {LANGUAGES.map((l) => (
//                 <MenuItem key={l} value={l}>
//                   {t.language[l]}
//                 </MenuItem>
//               ))}
//             </TextField>
//           </Stack>
//         </Stack>

//         {!rangeInvalid && (
//           <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
//             {t.showingRange(start.format(DATE_FORMAT), end.format(DATE_FORMAT))}
//           </Typography>
//         )}

//         {errorMessage && (
//           <Alert
//             severity="error"
//             sx={{ mb: 2 }}
//             action={
//               !rangeInvalid && (
//                 <Button color="inherit" size="small" onClick={() => setReloadKey((k) => k + 1)}>
//                   {t.common.retry}
//                 </Button>
//               )
//             }
//           >
//             {errorMessage}
//           </Alert>
//         )}

//         <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", lg: "repeat(2, 1fr)" } }}>
//           <NatureOfCall data={report?.natureOfCall} loading={loading} t={t} locale={locale} />
//           <AmbulanceAverageTime data={report?.ambulanceTimes} loading={loading} t={t} locale={locale} />
//           <PatientAverageTime data={report?.providerTime} loading={loading} t={t} locale={locale} />
//           <TotalTraffic data={report?.patientTraffic} loading={loading} t={t} locale={locale} />
//         </Box>
//       </Container>
//     </LocalizationProvider>
//   );
// }

import { useCallback, useEffect, useMemo, useState } from "react";
import dayjs, { type Dayjs } from "dayjs";
import "dayjs/locale/es";
import { Alert, Box, Button, Container, MenuItem, Stack, TextField, Typography } from "@mui/material";
import { DatePicker } from "@mui/x-date-pickers/DatePicker";
import { LocalizationProvider } from "@mui/x-date-pickers/LocalizationProvider";
import { AdapterDayjs } from "@mui/x-date-pickers/AdapterDayjs";

import { ApiError, getDashboard, type DashboardReport } from "./api";
import { copy, DEFAULT_LANGUAGE, LANGUAGES, type Language } from "./copy";
import { NatureOfCall } from "./NatureOfCall";
import { AmbulanceAverageTime } from "./AmbulanceAverageTime";
import { PatientAverageTime } from "./PatientAverageTime";
import { TotalTraffic } from "./TotalTraffic";

const DATE_FORMAT = "YYYY-MM-DD";
const MAX_RANGE_DAYS = 366; // matches the backend limit

/** Default filter: today and the 6 days before it (last 7 days). */
function defaultRange(): { start: Dayjs; end: Dayjs } {
  const end = dayjs().startOf("day");
  return { start: end.subtract(6, "day"), end };
}

export default function Dashboard() {
  const [language, setLanguage] = useState<Language>(DEFAULT_LANGUAGE);
  const [{ start, end }, setRange] = useState(defaultRange);
  const [report, setReport] = useState<DashboardReport | undefined>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | Error | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const t = copy[language];
  const locale = language; // "en" | "es" are valid BCP-47 tags for Intl

  const rangeInvalid = useMemo(
    () => start.isAfter(end, "day") || end.diff(start, "day") + 1 > MAX_RANGE_DAYS,
    [start, end],
  );

  // One request per range change. A newer request cancels the older one,
  // so a slow earlier response can never overwrite newer data.
  useEffect(() => {
    if (rangeInvalid) return;
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    getDashboard({ startDate: start.format(DATE_FORMAT), endDate: end.format(DATE_FORMAT) }, controller.signal)
      .then((data) => {
        setReport(data);
        setLoading(false);
      })
      .catch((err: Error) => {
        if (err.name === "AbortError") return;
        setError(err);
        setLoading(false);
      });

    return () => controller.abort();
  }, [start, end, rangeInvalid, reloadKey]);

  const reset = useCallback(() => setRange(defaultRange()), []);

  const errorMessage = rangeInvalid
    ? t.errors.invalidRange
    : error instanceof ApiError
      ? error.kind === "network"
        ? t.errors.network
        : error.kind === "invalid-range"
          ? t.errors.invalidRange
          : t.errors.generic
      : error
        ? t.errors.generic
        : null;

  return (
    <LocalizationProvider dateAdapter={AdapterDayjs} adapterLocale={language}>
      <Container maxWidth="xl" sx={{ py: 3 }}>
        <Stack direction={{ xs: "column", md: "row" }} spacing={2} sx={{ mb: 2, justifyContent: "space-between" }}>
          <Box>
            <Typography variant="h4" component="h1">
              {t.title}
            </Typography>
            <Typography color="text.secondary">{t.subtitle}</Typography>
          </Box>

          <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: "center", flexWrap: "wrap" }}>
            <DatePicker
              label={t.filters.from}
              value={start}
              maxDate={end}
              onChange={(v) => v && setRange((r) => ({ ...r, start: v.startOf("day") }))}
              slotProps={{ textField: { size: "small" } }}
            />
            <DatePicker
              label={t.filters.to}
              value={end}
              minDate={start}
              onChange={(v) => v && setRange((r) => ({ ...r, end: v.startOf("day") }))}
              slotProps={{ textField: { size: "small" } }}
            />
            <Button variant="text" onClick={reset}>
              {t.filters.reset}
            </Button>
            <TextField
              select
              size="small"
              label={t.language.label}
              value={language}
              onChange={(e) => setLanguage(e.target.value as Language)}
              sx={{ minWidth: 120 }}
            >
              {LANGUAGES.map((l) => (
                <MenuItem key={l} value={l}>
                  {t.language[l]}
                </MenuItem>
              ))}
            </TextField>
          </Stack>
        </Stack>

        {!rangeInvalid && (
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            {t.showingRange(start.format(DATE_FORMAT), end.format(DATE_FORMAT))}
          </Typography>
        )}

        {errorMessage && (
          <Alert
            severity="error"
            sx={{ mb: 2 }}
            action={
              !rangeInvalid && (
                <Button color="inherit" size="small" onClick={() => setReloadKey((k) => k + 1)}>
                  {t.common.retry}
                </Button>
              )
            }
          >
            {errorMessage}
          </Alert>
        )}

        <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", lg: "repeat(2, 1fr)" } }}>
          <NatureOfCall data={report?.natureOfCall} loading={loading} t={t} locale={locale} />
          <AmbulanceAverageTime data={report?.ambulanceTimes} loading={loading} t={t} locale={locale} />
          <PatientAverageTime data={report?.providerTime} loading={loading} t={t} locale={locale} />
          <TotalTraffic data={report?.patientTraffic} loading={loading} t={t} locale={locale} />
        </Box>
      </Container>
    </LocalizationProvider>
  );
}