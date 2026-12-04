import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LoginPage } from "@/components/auth/LoginPage";

const authActions = vi.hoisted(() => ({
  signInWithPassword: vi.fn(),
  signUpWithPassword: vi.fn(),
  signInWithGoogle: vi.fn(),
  requestPasswordReset: vi.fn(),
  updatePassword: vi.fn(),
}));

vi.mock("@/hooks/auth-context", () => ({
  useAuth: () => ({ error: null }),
}));

vi.mock("@/services/auth", () => authActions);

describe("LoginPage authentication", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authActions.signInWithPassword.mockResolvedValue(undefined);
    authActions.signUpWithPassword.mockResolvedValue(false);
    authActions.signInWithGoogle.mockResolvedValue(undefined);
    authActions.requestPasswordReset.mockResolvedValue(undefined);
  });

  it("uses Supabase email/password sign-in instead of accepting form values locally", async () => {
    render(<LoginPage />);
    fireEvent.change(screen.getByLabelText("Email address"), {
      target: { value: "  user@company.test " },
    });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "valid-password" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign In" }));

    await waitFor(() => {
      expect(authActions.signInWithPassword).toHaveBeenCalledWith(
        "user@company.test",
        "valid-password",
      );
    });
  });

  it("creates an email account and explains that company access needs approval", async () => {
    render(<LoginPage />);
    fireEvent.click(screen.getByRole("button", { name: "Create an account" }));
    fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "New Member" } });
    fireEvent.change(screen.getByLabelText("Email address"), {
      target: { value: "new@company.test" },
    });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "valid-password" } });
    fireEvent.change(screen.getByLabelText("Confirm password"), {
      target: { value: "valid-password" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create Account" }));

    await waitFor(() => {
      expect(authActions.signUpWithPassword).toHaveBeenCalledWith(
        "new@company.test",
        "valid-password",
        "New Member",
      );
    });
    expect(await screen.findByText(/approval is required/i)).toBeInTheDocument();
  });

  it("offers Google OAuth for new account registrations", async () => {
    render(<LoginPage />);
    fireEvent.click(screen.getByRole("button", { name: "Create an account" }));
    fireEvent.click(screen.getByRole("button", { name: "Continue with Google" }));

    await waitFor(() => expect(authActions.signInWithGoogle).toHaveBeenCalledOnce());
  });

  it("sends a password-reset request to Supabase", async () => {
    render(<LoginPage />);
    fireEvent.click(screen.getByRole("button", { name: "Forgot password?" }));
    fireEvent.change(screen.getByLabelText("Email address"), {
      target: { value: "user@company.test" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send Reset Link" }));

    await waitFor(() =>
      expect(authActions.requestPasswordReset).toHaveBeenCalledWith("user@company.test"),
    );
    expect(await screen.findByText(/password reset link has been sent/i)).toBeInTheDocument();
  });
});
