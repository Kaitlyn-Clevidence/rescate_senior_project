// Author(s): Sophia Koshy
// Start date: 2026-12-02
// Last updated: 2026-12-08
// P5: MVP
// Purpose: Settings page for admins to manage users, including changing roles and removing users. 

// LATER: add FormDefinitionService.addField so admin can add new fields to the form.
// The page is not yet fully functional; the "Edit" button will eventually lead to a change-password page (different from SetupPage).

import { useEffect, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Container,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Divider,
  MenuItem,
  Paper,
  Select,
  Snackbar,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import { useThemePreference, type ThemePreference } from "../theme/useThemePreference";
import { ApiError, changeRole, listUsers, removeUser, ROLES, type AdminUser, type Role, type UserStatus } from "./api";
import { requestPasswordReset } from "../account/api";
import { copy, DEFAULT_LANGUAGE, LANGUAGES, type Copy, type Language } from "./copy";

const INVITE_PATH = "/invite";

const STATUS_COLOR: Record<UserStatus, "success" | "warning" | "default"> = {
  active: "success",
  invited: "warning",
  terminated: "default",
};

type Notice =
  | { severity: "error"; error: unknown }
  | { severity: "success"; kind: "roleChanged"; who: string; role: Role }
  | { severity: "success"; kind: "removed"; who: string }
  | { severity: "success"; kind: "resetRequested"; who: string }
  | { severity: "error"; resetError: string };

function noticeText(notice: Notice, t: Copy): string {
  if (notice.severity === "error") {
    if ("resetError" in notice) {
      return notice.resetError === "network_error" ? t.errors.network
        : notice.resetError === "rate_limited" ? t.errors.rateLimited : t.errors.generic;
    }
    return messageFor(notice.error, t);
  }
  if (notice.kind === "roleChanged") return t.notices.roleChanged(notice.who, t.roles[notice.role]);
  if (notice.kind === "resetRequested") return t.notices.resetRequested(notice.who);
  return t.notices.removed(notice.who);
}

function messageFor(error: unknown, t: Copy): string {
  if (error instanceof ApiError) {
    switch (error.code) {
      case "unauthorized":
        return t.errors.unauthorized;
      case "forbidden":
        return t.errors.forbidden;
      case "not_found":
        return t.errors.notFound;
      case "cannot_modify_self":
        return t.errors.cannotModifySelf;
      case "network":
        return t.errors.network;
    }
  }
  return t.errors.generic;
}

// Inside the app shell the nav bar owns language and theme, so the page follows them;
// on its own the page keeps its own.
interface AdminSettingsPageProps {
  language?: Language;
  onLanguageChange?: (language: Language) => void;
  theme?: ThemePreference;
  onThemeChange?: (theme: ThemePreference) => void;
}

export default function AdminSettingsPage(props: AdminSettingsPageProps = {}) {
  const [ownLanguage, setOwnLanguage] = useState<Language>(DEFAULT_LANGUAGE);
  const ownTheme = useThemePreference();
  const language = props.language ?? ownLanguage;
  const setLanguage = props.onLanguageChange ?? setOwnLanguage;
  const theme = props.theme ?? ownTheme.theme;
  const setTheme = props.onThemeChange ?? ownTheme.setTheme;
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loaded, setLoaded] = useState<{ key: number; error: unknown } | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [busy, setBusy] = useState<ReadonlySet<number>>(new Set());
  const [notice, setNotice] = useState<Notice | null>(null);
  const [pendingRemove, setPendingRemove] = useState<AdminUser | null>(null);

  const t = copy[language];
  const loading = loaded?.key !== reloadKey;
  const loadError = loaded !== null && loaded.key === reloadKey ? loaded.error : null;

  useEffect(() => {
    const controller = new AbortController();

    listUsers(controller.signal)
      .then((list) => {
        setUsers(list);
        setLoaded({ key: reloadKey, error: null });
      })
      .catch((err: Error) => {
        if (err.name === "AbortError") return;
        setLoaded({ key: reloadKey, error: err });
      });

    return () => controller.abort();
  }, [reloadKey]);

  function markBusy(userId: number, on: boolean) {
    setBusy((previous) => {
      const next = new Set(previous);
      if (on) next.add(userId);
      else next.delete(userId);
      return next;
    });
  }

  function fail(error: unknown) {
    setNotice({ severity: "error", error });
    if (error instanceof ApiError && error.code === "not_found") setReloadKey((k) => k + 1);
  }

  async function handleRoleChange(user: AdminUser, role: Role) {
    if (role === user.role) return;
    markBusy(user.user_id, true);
    try {
      await changeRole(user.user_id, role);
      setUsers((list) => list.map((u) => (u.user_id === user.user_id ? { ...u, role } : u)));
      setNotice({ severity: "success", kind: "roleChanged", who: user.name ?? user.email, role });
    } catch (error) {
      fail(error);
    } finally {
      markBusy(user.user_id, false);
    }
  }

  async function confirmRemove() {
    const user = pendingRemove;
    if (!user) return;
    setPendingRemove(null);
    markBusy(user.user_id, true);
    try {
      await removeUser(user.user_id);
      setUsers((list) => list.map((u) => (u.user_id === user.user_id ? { ...u, status: "terminated" } : u)));
      setNotice({ severity: "success", kind: "removed", who: user.name ?? user.email });
    } catch (error) {
      fail(error);
    } finally {
      markBusy(user.user_id, false);
    }
  }

  async function handlePasswordReset(user: AdminUser) {
    markBusy(user.user_id, true);
    const result = await requestPasswordReset(user.email);
    if (result.ok) {
      setNotice({ severity: "success", kind: "resetRequested", who: user.email });
    } else {
      setNotice({ severity: "error", resetError: result.error });
    }
    markBusy(user.user_id, false);
  }

  return (
    <Container maxWidth="lg" sx={{ py: 3 }}>
      <Typography variant="h4" component="h1" sx={{ mb: 3 }}>
        {t.title}
      </Typography>

      <Typography variant="h6" component="h2" sx={{ mb: 1.5 }}>
        {t.yourSettings}
      </Typography>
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

      <Divider sx={{ my: 3 }} />

      <Stack direction={{ xs: "column", sm: "row" }} spacing={2} sx={{ mb: 2, justifyContent: "space-between" }}>
        <Box>
          <Typography variant="h6" component="h2">
            {t.accountManagement}
          </Typography>
          <Typography color="text.secondary">{t.subtitle}</Typography>
        </Box>
        <Button variant="contained" href={INVITE_PATH} sx={{ alignSelf: { sm: "center" } }}>
          {t.inviteButton}
        </Button>
      </Stack>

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
          <Typography color="text.secondary">{t.table.loading}</Typography>
        </Stack>
      )}

      {!loading && loadError === null && users.length === 0 && (
        <Typography color="text.secondary">{t.table.empty}</Typography>
      )}

      {!loading && users.length > 0 && (
        <TableContainer component={Paper} variant="outlined">
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>{t.table.name}</TableCell>
                <TableCell>{t.table.email}</TableCell>
                <TableCell>{t.table.role}</TableCell>
                <TableCell>{t.table.status}</TableCell>
                <TableCell align="right">{t.table.actions}</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {users.map((u) => {
                const who = u.name ?? u.email;
                const terminated = u.status === "terminated";
                const rowBusy = busy.has(u.user_id);
                return (
                  <TableRow key={u.user_id} hover>
                    <TableCell>
                      {u.name ?? (
                        <Typography component="span" color="text.secondary">
                          {t.table.pending}
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell>{u.email}</TableCell>
                    <TableCell>
                      <Select
                        size="small"
                        value={u.role}
                        disabled={terminated || rowBusy}
                        onChange={(e) => void handleRoleChange(u, e.target.value as Role)}
                        SelectDisplayProps={{ "aria-label": t.table.roleFor(who) }}
                        sx={{ minWidth: 140 }}
                      >
                        {ROLES.map((r) => (
                          <MenuItem key={r} value={r}>
                            {t.roles[r]}
                          </MenuItem>
                        ))}
                      </Select>
                    </TableCell>
                    <TableCell>
                      <Chip size="small" color={STATUS_COLOR[u.status]} label={t.statuses[u.status]} />
                    </TableCell>
                    <TableCell align="right">
                      <Button
                        size="small"
                        disabled={u.status !== "active" || rowBusy}
                        onClick={() => void handlePasswordReset(u)}
                        aria-label={t.actions.resetPasswordFor(who)}
                      >
                        {t.actions.resetPassword}
                      </Button>
                      <Button
                        size="small"
                        color="error"
                        disabled={terminated || rowBusy}
                        onClick={() => setPendingRemove(u)}
                        aria-label={t.actions.removeFor(who)}
                      >
                        {t.actions.remove}
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      <Dialog open={pendingRemove !== null} onClose={() => setPendingRemove(null)}>
        <DialogTitle>{t.removeDialog.title}</DialogTitle>
        <DialogContent>
          <DialogContentText>
            {pendingRemove ? t.removeDialog.body(pendingRemove.name ?? pendingRemove.email) : ""}
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPendingRemove(null)}>{t.removeDialog.cancel}</Button>
          <Button color="error" variant="contained" onClick={() => void confirmRemove()}>
            {t.removeDialog.confirm}
          </Button>
        </DialogActions>
      </Dialog>

      {notice && (
        <Snackbar open autoHideDuration={6000} onClose={() => setNotice(null)}>
          <Alert severity={notice.severity} onClose={() => setNotice(null)}>
            {noticeText(notice, t)}
          </Alert>
        </Snackbar>
      )}
    </Container>
  );
}