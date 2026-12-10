// Author(s): Sophia Koshy
// Start date: 2026-12-09
// Last updated: 2026-12-09
// P5: MVP
// Purpose: 

// include: theme (light or dark), language (en or es), display their email associated, and an option to send a password reset email
//AccountService.requestReset, MailService, User.languagePreferred

// LATER: the Reset password button will open the separate reset-password page
// (AccountService.requestReset sends the link through MailService). It does nothing yet.

import { useEffect, useState } from "react";
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Container,
  Divider,
  MenuItem,
  Paper,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import { useThemePreference, type ThemePreference } from "../theme/useThemePreference";
import { ApiError, getMySettings, type UserSettings } from "./api";
import { copy, DEFAULT_LANGUAGE, LANGUAGES, type Copy, type Language } from "./copy";

function messageFor(error: unknown, t: Copy): string {
  if (error instanceof ApiError) {
    switch (error.code) {
      case "unauthorized":
        return t.errors.unauthorized;
      case "not_found":
        return t.errors.notFound;
      case "network":
        return t.errors.network;
    }
  }
  return t.errors.generic;
}

interface UserSettingsPageProps {
  language?: Language;
  onLanguageChange?: (language: Language) => void;
  theme?: ThemePreference;
  onThemeChange?: (theme: ThemePreference) => void;
}

export default function UserSettingsPage(props: UserSettingsPageProps = {}) {
  const ownTheme = useThemePreference();
  const theme = props.theme ?? ownTheme.theme;
  const setTheme = props.onThemeChange ?? ownTheme.setTheme;
  // null until the person picks one; then the page starts in their saved language
  const [chosenLanguage, setChosenLanguage] = useState<Language | null>(null);
  const setLanguage = props.onLanguageChange ?? setChosenLanguage;
  const [reloadKey, setReloadKey] = useState(0);
  const [loaded, setLoaded] = useState<{ key: number; settings: UserSettings | null; error: unknown } | null>(null);

  const current = loaded !== null && loaded.key === reloadKey ? loaded : null;
  const settings = current?.settings ?? null;
  const loadError = current?.error ?? null;
  const loading = current === null;

  const language: Language = props.language ?? chosenLanguage ?? settings?.language ?? DEFAULT_LANGUAGE;
  const t = copy[language];

  useEffect(() => {
    const controller = new AbortController();

    getMySettings(controller.signal)
      .then((found) => setLoaded({ key: reloadKey, settings: found, error: null }))
      .catch((err: Error) => {
        if (err.name === "AbortError") return;
        setLoaded({ key: reloadKey, settings: null, error: err });
      });

    return () => controller.abort();
  }, [reloadKey]);

  return (
    <Container maxWidth="sm" sx={{ py: 3 }}>
      <Typography variant="h4" component="h1" sx={{ mb: 0.5 }}>
        {t.userSettings.title}
      </Typography>
      <Typography color="text.secondary" sx={{ mb: 3 }}>
        {t.userSettings.subtitle}
      </Typography>

      {loadError !== null && (
        <Alert
          severity="error"
          sx={{ mb: 2 }}
          action={
            <Button color="inherit" size="small" onClick={() => setReloadKey((k) => k + 1)}>
              {t.errors.retry}
            </Button>
          }
        >
          {messageFor(loadError, t)}
        </Alert>
      )}

      {loading && (
        <Stack direction="row" spacing={1} sx={{ alignItems: "center", py: 4 }}>
          <CircularProgress size={20} />
          <Typography color="text.secondary">{t.userSettings.loading}</Typography>
        </Stack>
      )}

      {settings !== null && (
        <Paper variant="outlined" sx={{ p: 3 }}>
          <Stack spacing={3}>
            <Box>
              <Typography variant="overline" color="text.secondary">
                {t.userSettings.email}
              </Typography>
              <Typography>{settings.email}</Typography>
            </Box>

            <Divider />

            <Stack direction="row" spacing={2} useFlexGap sx={{ alignItems: "center", flexWrap: "wrap" }}>
              <TextField
                select
                size="small"
                label={t.language.label}
                value={language}
                onChange={(e) => setLanguage(e.target.value as Language)}
                sx={{ minWidth: 140 }}
              >
                {LANGUAGES.map((l) => (
                  <MenuItem key={l} value={l}>
                    {t.language[l]}
                  </MenuItem>
                ))}
              </TextField>
              <ToggleButtonGroup
                exclusive
                size="small"
                value={theme}
                aria-label={t.theme.label}
                onChange={(_, value) => {
                  if (value) setTheme(value as typeof theme);
                }}
              >
                <ToggleButton value="system">{t.theme.system}</ToggleButton>
                <ToggleButton value="light">{t.theme.light}</ToggleButton>
                <ToggleButton value="dark">{t.theme.dark}</ToggleButton>
              </ToggleButtonGroup>
            </Stack>

            <Divider />

            <Box>
              <Typography variant="overline" color="text.secondary">
                {t.userSettings.password}
              </Typography>
              <Box>
                {/* LATER: goes to the reset-password page. Intentionally empty for now. */}
                <Button variant="outlined">{t.userSettings.resetPasswordButton}</Button>
              </Box>
            </Box>
          </Stack>
        </Paper>
      )}
    </Container>
  );
}
