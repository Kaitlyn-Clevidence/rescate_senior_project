// Author(s): Sophia Koshy
// Start date: 2026-12-02
// Last updated: 2026-12-08
// P5: MVP
// Purpose: test the admin settings page

// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import { ApiError, changeRole, listUsers, removeUser, type AdminUser } from "../src/settings/api";
import { requestPasswordReset } from "../src/account/api";
import AdminSettingsPage from "../src/settings/AdminSettingsPage";

vi.mock("../src/account/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/account/api")>();
  return { ...actual, requestPasswordReset: vi.fn() };
});

vi.mock("../src/settings/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/settings/api")>();
  return { ...actual, listUsers: vi.fn(), changeRole: vi.fn(), removeUser: vi.fn() };
});

const mockedList = vi.mocked(listUsers);
const mockedChangeRole = vi.mocked(changeRole);
const mockedRemove = vi.mocked(removeUser);
const mockedRequestPasswordReset = vi.mocked(requestPasswordReset);

const users: AdminUser[] = [
  { user_id: 1, name: "Ada Admin", email: "ada@x.org", role: "admin", status: "active" },
  { user_id: 2, name: "Nina Nurse", email: "nina@x.org", role: "provider", status: "active" },
  { user_id: 3, name: null, email: "new@x.org", role: "trainee", status: "invited" },
  { user_id: 4, name: "Gus Gone", email: "gone@x.org", role: "board", status: "terminated" },
];

beforeEach(() => {
  mockedList.mockReset().mockResolvedValue(users);
  mockedChangeRole.mockReset().mockResolvedValue(undefined);
  mockedRemove.mockReset().mockResolvedValue(undefined);
  mockedRequestPasswordReset.mockReset().mockResolvedValue({ ok: true });
});
afterEach(cleanup);

describe("AdminSettingsPage", () => {
  it("lists every user with their email, role and status", async () => {
    render(<AdminSettingsPage />);

    expect(await screen.findByText("Nina Nurse")).toBeInTheDocument();
    expect(screen.getByText("nina@x.org")).toBeInTheDocument();
    expect(screen.getAllByText("Active")).toHaveLength(2);
    expect(screen.getByText("Invited")).toBeInTheDocument();
    expect(screen.getByText("Terminated")).toBeInTheDocument();
    expect(screen.getByText("Not set up yet")).toBeInTheDocument();
  });

  it("has an Invite new user button that goes to /invite", async () => {
    render(<AdminSettingsPage />);
    await screen.findByText("Nina Nurse");

    expect(screen.getByRole("link", { name: "Invite new user" })).toHaveAttribute("href", "/invite");
  });

  it("requests a password reset email for the selected user", async () => {
    render(<AdminSettingsPage />);
    const row = (await screen.findByText("Nina Nurse")).closest("tr")!;
    await userEvent.click(within(row).getByRole("button", { name: "Send password reset email to Nina Nurse" }));

    expect(mockedRequestPasswordReset).toHaveBeenCalledWith("nina@x.org");
    expect(await screen.findByText("Password reset email request submitted for nina@x.org.")).toBeInTheDocument();
  });

  it("shows an error when the reset request cannot reach the server", async () => {
    mockedRequestPasswordReset.mockResolvedValue({ ok: false, error: "network_error" });
    render(<AdminSettingsPage />);
    const row = (await screen.findByText("Nina Nurse")).closest("tr")!;
    await userEvent.click(within(row).getByRole("button", { name: "Send password reset email to Nina Nurse" }));

    expect(await screen.findByText("Could not reach the server. Check your connection and try again.")).toBeInTheDocument();
  });

  it("changes a role from the dropdown and confirms it", async () => {
    render(<AdminSettingsPage />);
    await screen.findByText("Nina Nurse");

    await userEvent.click(screen.getByRole("combobox", { name: "Role for Nina Nurse" }));
    await userEvent.click(await screen.findByRole("option", { name: "Board" }));

    expect(mockedChangeRole).toHaveBeenCalledWith(2, "board");
    expect(await screen.findByText("Nina Nurse is now Board.")).toBeInTheDocument();
  });

  it("shows the server's refusal and leaves the role unchanged", async () => {
    mockedChangeRole.mockRejectedValue(new ApiError("cannot_modify_self", "no", 409));
    render(<AdminSettingsPage />);
    await screen.findByText("Ada Admin");

    await userEvent.click(screen.getByRole("combobox", { name: "Role for Ada Admin" }));
    await userEvent.click(await screen.findByRole("option", { name: "Trainee" }));

    expect(await screen.findByText("You cannot change or remove your own account.")).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Role for Ada Admin" })).toHaveTextContent("Admin");
  });

  it("asks before removing, then marks the account terminated", async () => {
    render(<AdminSettingsPage />);
    await screen.findByText("Nina Nurse");

    await userEvent.click(screen.getByRole("button", { name: "Remove Nina Nurse" }));
    const dialog = await screen.findByRole("dialog");
    expect(mockedRemove).not.toHaveBeenCalled();

    await userEvent.click(within(dialog).getByRole("button", { name: "Remove account" }));

    expect(mockedRemove).toHaveBeenCalledWith(2);
    expect(await screen.findByText("Nina Nurse was removed.")).toBeInTheDocument();
    expect(screen.getAllByText("Terminated")).toHaveLength(2);
  });

  it("does nothing when the removal is cancelled", async () => {
    render(<AdminSettingsPage />);
    await screen.findByText("Nina Nurse");

    await userEvent.click(screen.getByRole("button", { name: "Remove Nina Nurse" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));

    expect(mockedRemove).not.toHaveBeenCalled();
    expect(screen.getAllByText("Active")).toHaveLength(2);
  });

  it("disables changes for terminated accounts", async () => {
    render(<AdminSettingsPage />);
    await screen.findByText("Gus Gone");

    expect(screen.getByRole("button", { name: "Remove Gus Gone" })).toBeDisabled();
    expect(screen.getByRole("combobox", { name: "Role for Gus Gone" })).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("button", { name: "Send password reset email to Gus Gone" })).toBeDisabled();
    const invitedRow = screen.getByText("Not set up yet").closest("tr")!;
    expect(within(invitedRow).getByRole("button", { name: "Send password reset email to new@x.org" })).toBeDisabled();
  });

  it("shows a message and a working Retry when the list cannot be loaded", async () => {
    mockedList.mockRejectedValueOnce(new ApiError("forbidden", "no", 403));
    render(<AdminSettingsPage />);

    expect(await screen.findByText("Only admins can do this.")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Retry" }));

    expect(await screen.findByText("Nina Nurse")).toBeInTheDocument();
    expect(mockedList).toHaveBeenCalledTimes(2);
  });

  it("switches the page to Spanish", async () => {
    render(<AdminSettingsPage />);
    await screen.findByText("Nina Nurse");

    await userEvent.click(screen.getByRole("combobox", { name: /language/i }));
    await userEvent.click(await screen.findByRole("option", { name: "Español" }));

    expect(await screen.findByRole("heading", { name: "Configuración de administrador" })).toBeInTheDocument();
    expect(screen.getByText("Dado de baja")).toBeInTheDocument();
  });
});
