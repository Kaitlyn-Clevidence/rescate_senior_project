// Author(s): Sophia Koshy
// Start date: 2026-12-1
// Last updated: 2026-12-1
// P5: MVP
// Purpose: Main dashboard view for insights

// npm install @mui/material @emotion/react @emotion/styled @mui/x-date-pickers @mui/x-charts dayjs
// npm install @mui/x-charts @mui/x-date-pickers dayjs @emotion/react @emotion/styled
// npm install @mui/x-charts @mui/x-date-pickers dayjs

//NatureOfCall, PatientAverageTime, TotalTraffic, AmbulanceAverageTime, copy.ts, api,ts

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
const MAX_RANGE_DAYS = 366; 

function defaultRange(): { start: Dayjs; end: Dayjs } {
  const end = dayjs().startOf("day");
  return { start: end.subtract(6, "day"), end };
}


export default function Dashboard({ language: shellLanguage }: { language?: Language } = {}) {
  const [ownLanguage, setLanguage] = useState<Language>(DEFAULT_LANGUAGE);
  const language = shellLanguage ?? ownLanguage;
  const [{ start, end }, setRange] = useState(defaultRange);
  const [report, setReport] = useState<DashboardReport | undefined>();
  const [settled, setSettled] = useState<{ key: string; error: ApiError | Error | null } | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  
  const t = copy[language];
  const locale = language;

  const rangeInvalid = useMemo(
    () => start.isAfter(end, "day") || end.diff(start, "day") + 1 > MAX_RANGE_DAYS,
    [start, end],
  );

  const requestKey = rangeInvalid ? null : `${start.format(DATE_FORMAT)}|${end.format(DATE_FORMAT)}|${reloadKey}`;
  const loading = requestKey !== null && settled?.key !== requestKey;
  const error = settled !== null && settled.key === requestKey ? settled.error : null;

  useEffect(() => {
    if (requestKey === null) return;
    const controller = new AbortController();

    getDashboard({ startDate: start.format(DATE_FORMAT), endDate: end.format(DATE_FORMAT) }, controller.signal)
      .then((data) => {
        setReport(data);
        setSettled({ key: requestKey, error: null });
      })
      .catch((err: Error) => {
        if (err.name === "AbortError") return;
        setSettled({ key: requestKey, error: err });
      });

    return () => controller.abort();
  }, [requestKey, start, end]);

  const reset = useCallback(() => setRange(defaultRange()), []);

  const errorMessage =  rangeInvalid || (error instanceof ApiError && error.kind === "invalid-range")
      ? t.errors.invalidRange
      : error
        ? t.errors.network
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
            {!shellLanguage && (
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
            )}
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