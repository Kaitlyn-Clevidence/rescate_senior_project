
// Author(s): Sophia Koshy
// Start date: 2026-12-09
// Last updated: 2026-12-09
// P5: MVP
// Purpose:
 

// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import { requestPasswordReset } from "../src/account/api";
import { ApiError, getMySettings, type UserSettings } from "../src/settings/api";
import UserSettingsPage from "../src/settings/UserSettingsPage";

// Keep the real ApiError, but replace the network call.
vi.mock("../src/settings/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/settings/api")>();
  return { ...actual, getMySettings: vi.fn() };
});

// The page's theme comes from the app's preference hook; use a simple stand-in.
const setTheme = vi.fn();
vi.mock("../src/theme/useThemePreference", () => ({
  useThemePreference: () => ({ theme: "system", setTheme }),
}));

vi.mock("../src/account/api", () => ({ requestPasswordReset: vi.fn() }));

const mockedGet = vi.mocked(getMySettings);
const mockedReset = vi.mocked(requestPasswordReset);

const nina: UserSettings = { email: "nina@x.org", name: "Nina Nurse", role: "provider", language: "en" };

beforeEach(() => {
  mockedGet.mockReset().mockResolvedValue(nina);
  setTheme.mockReset();
  mockedReset.mockReset().mockResolvedValue({ ok: true });
});
afterEach(cleanup);

describe("UserSettingsPage", () => {
  it("shows the person's own email", async () => {
    render(<UserSettingsPage />);

    expect(await screen.findByText("nina@x.org")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "My settings" })).toBeInTheDocument();
  });

  it("starts in the language saved on the account", async () => {
    mockedGet.mockResolvedValue({ ...nina, language: "es" });
    render(<UserSettingsPage />);

    //expect(await screen.findByRole("heading", { name: "Mi configuración" })).toBeInTheDocument();
    //expect(await screen.findByRole("heading", { name: "Mi configuración" })).toBeInTheDocument();
    //expect(screen.getByRole("button", { name: "Restablecer contraseña" })).toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: "Mis Ajustes" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Restablecer Contraseña" })).toBeInTheDocument();

  });

  it("switches the page language from the dropdown", async () => {
    render(<UserSettingsPage />);
    await screen.findByText("nina@x.org");

    await userEvent.click(screen.getByRole("combobox", { name: "Language" }));
    await userEvent.click(await screen.findByRole("option", { name: "Español" }));

    //expect(screen.getByRole("heading", { name: "Mi configuración" })).toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: "Mis Ajustes" })).toBeInTheDocument();
  });

  it("changes the theme from the toggle", async () => {
    render(<UserSettingsPage />);
    await screen.findByText("nina@x.org");

    await userEvent.click(screen.getByRole("button", { name: "Dark" }));

    expect(setTheme).toHaveBeenCalledWith("dark");
  });

  it("asks for a reset email to the person's own address and says so", async () => {
    render(<UserSettingsPage />);
    await screen.findByText("nina@x.org");

    await userEvent.click(screen.getByRole("button", { name: "Reset password" }));

    expect(mockedReset).toHaveBeenCalledExactlyOnceWith("nina@x.org");
    expect(await screen.findByText(/Password reset email request submitted for nina@x.org/)).toBeInTheDocument();
  });

  it("shows why the reset request failed, in the language picked", async () => {
    mockedReset.mockResolvedValue({ ok: false, error: "rate_limited" });
    const { rerender } = render(<UserSettingsPage language="en" />);
    await screen.findByText("nina@x.org");
    await userEvent.click(screen.getByRole("button", { name: "Reset password" }));
    expect(await screen.findByText(/Too many reset requests/)).toBeInTheDocument();

    rerender(<UserSettingsPage language="es" />);
    expect(await screen.findByText(/Demasiadas solicitudes/)).toBeInTheDocument();
  });

  it("shows a network problem when the reset request cannot reach the server", async () => {
    mockedReset.mockResolvedValue({ ok: false, error: "network_error" });
    render(<UserSettingsPage />);
    await screen.findByText("nina@x.org");
    await userEvent.click(screen.getByRole("button", { name: "Reset password" }));

    expect(await screen.findByText(/Could not reach the server/)).toBeInTheDocument();
  });

  it("shows an error with a Retry button when the settings cannot be loaded", async () => {
    mockedGet.mockRejectedValueOnce(new ApiError("network", "Network error"));
    render(<UserSettingsPage />);

    expect(await screen.findByText(/Could not reach the server/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("nina@x.org")).toBeInTheDocument();
    expect(mockedGet).toHaveBeenCalledTimes(2);
  });

  it("asks the person to sign in when the session has ended", async () => {
    mockedGet.mockRejectedValue(new ApiError("unauthorized", "Please sign in.", 401));
    render(<UserSettingsPage />);

    expect(await screen.findByText("Please sign in to continue.")).toBeInTheDocument();
  });

  it("shows an error that is already on screen in the language picked afterwards", async () => {
    mockedGet.mockRejectedValue(new ApiError("network", "Network error"));
    render(<UserSettingsPage language="en" />);
    expect(await screen.findByText(/Could not reach the server/)).toBeInTheDocument();

    cleanup();
    render(<UserSettingsPage language="es" />);
    expect(await screen.findByText(/No se pudo conectar con el servidor/)).toBeInTheDocument();
  });

  it("follows the language and theme the app passes in, and reports changes back", async () => {
    const onLanguageChange = vi.fn();
    const onThemeChange = vi.fn();
    render(<UserSettingsPage language="es" onLanguageChange={onLanguageChange} theme="light" onThemeChange={onThemeChange} />);

    expect(await screen.findByRole("heading", { name: "Mis Ajustes" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Oscuro" }));
    expect(onThemeChange).toHaveBeenCalledWith("dark");

    await userEvent.click(screen.getByRole("combobox", { name: "Idioma" }));
    await userEvent.click(await screen.findByRole("option", { name: "English" }));
    expect(onLanguageChange).toHaveBeenCalledWith("en");
    expect(setTheme).not.toHaveBeenCalled();
  });
});
