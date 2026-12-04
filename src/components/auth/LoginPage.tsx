import { useState, type FormEvent } from "react";
import {
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  FileText,
  Files,
  LockKeyhole,
  Mail,
  ShieldCheck,
} from "lucide-react";
import { BrandLogo } from "@/components/auth/BrandLogo";
import { useAuth } from "@/hooks/auth-context";
import {
  requestPasswordReset,
  signInWithGoogle,
  signInWithPassword,
  signUpWithPassword,
  updatePassword,
} from "@/services/auth";

const LOGIN_BUBBLES = [
  { left: "7%", top: "19%", size: 9, delay: "-1s", duration: "8s" },
  { left: "23%", top: "31%", size: 14, delay: "-5s", duration: "11s" },
  { left: "43%", top: "17%", size: 7, delay: "-3s", duration: "7s" },
  { left: "72%", top: "20%", size: 16, delay: "-7s", duration: "10s" },
  { left: "89%", top: "30%", size: 10, delay: "-2s", duration: "9s" },
  { left: "9%", top: "43%", size: 13, delay: "-6s", duration: "12s" },
  { left: "28%", top: "48%", size: 8, delay: "-4s", duration: "8s" },
  { left: "56%", top: "39%", size: 11, delay: "-8s", duration: "11s" },
  { left: "81%", top: "47%", size: 7, delay: "-2s", duration: "7s" },
  { left: "95%", top: "56%", size: 14, delay: "-5s", duration: "10s" },
  { left: "14%", top: "65%", size: 8, delay: "-7s", duration: "9s" },
  { left: "37%", top: "73%", size: 12, delay: "-3s", duration: "12s" },
  { left: "68%", top: "67%", size: 9, delay: "-6s", duration: "8s" },
  { left: "87%", top: "78%", size: 15, delay: "-1s", duration: "11s" },
  { left: "4%", top: "84%", size: 10, delay: "-8s", duration: "10s" },
  { left: "51%", top: "88%", size: 7, delay: "-4s", duration: "7s" },
] as const;

function DocumentIllustration() {
  return (
    <div className="relative mx-auto mt-6 w-full max-w-[450px]">
      <div className="absolute -left-8 top-12 size-28 rounded-full bg-[#FFA51F]/10 blur-2xl" />
      <div className="absolute -right-4 bottom-3 size-36 rounded-full bg-sky-300/10 blur-3xl" />
      <div className="relative overflow-hidden rounded-[26px] border border-white/15 bg-white/[0.07] p-5 shadow-[0_28px_70px_rgba(1,10,31,0.35)] backdrop-blur-sm sm:p-7">
        <div className="mb-5 flex items-center justify-between">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-white/55">
              Workspace overview
            </p>
            <p className="mt-1 text-sm font-medium text-white">Your documents, in sync</p>
          </div>
          <span className="grid size-10 place-items-center rounded-xl bg-[#FFA51F] text-[#0B1E4B]">
            <Files className="size-5" aria-hidden="true" />
          </span>
        </div>
        <div className="grid grid-cols-[1.05fr_0.95fr] gap-3">
          <div className="relative min-h-[172px] overflow-hidden rounded-2xl bg-[#F7F9FD] p-4 text-[#142D70]">
            <div className="flex items-center justify-between">
              <span className="grid size-8 place-items-center rounded-lg bg-[#142D70] text-white">
                <FileText className="size-4" aria-hidden="true" />
              </span>
              <span className="rounded-full bg-emerald-50 px-2 py-1 text-[9px] font-semibold text-emerald-700">
                APPROVED
              </span>
            </div>
            <p className="mt-5 text-[10px] font-bold uppercase tracking-[0.16em] text-[#53617D]">
              Quotation
            </p>
            <p className="mt-1 font-display text-lg font-semibold">QT-2026-084</p>
            <div className="mt-3 space-y-1.5">
              <span className="block h-1 w-4/5 rounded bg-[#DCE3F0]" />
              <span className="block h-1 w-3/5 rounded bg-[#DCE3F0]" />
            </div>
            <div className="absolute -bottom-5 -right-4 size-16 rounded-full border-[10px] border-[#FFA51F]/15" />
          </div>
          <div className="flex flex-col gap-3">
            <div className="flex-1 rounded-2xl border border-white/10 bg-[#18366F] p-4">
              <p className="text-[9px] font-semibold uppercase tracking-[0.16em] text-white/55">
                Documents this month
              </p>
              <div className="mt-2 flex items-end justify-between">
                <p className="font-display text-3xl font-semibold text-white">128</p>
                <div className="mb-1 flex h-7 items-end gap-1">
                  {[12, 19, 14, 24, 18, 27].map((height, index) => (
                    <span key={index} className="w-1.5 rounded-t bg-[#FFA51F]" style={{ height }} />
                  ))}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-3 rounded-2xl bg-white/[0.09] p-3">
              <span className="grid size-9 place-items-center rounded-xl bg-white/10 text-[#FFA51F]">
                <Check className="size-4" aria-hidden="true" />
              </span>
              <div>
                <p className="text-[11px] font-medium text-white">Ready when you are</p>
                <p className="mt-0.5 text-[9px] text-white/55">A clear view of every record</p>
              </div>
            </div>
          </div>
        </div>
        <div className="mt-4 flex items-center gap-2 text-[10px] font-medium tracking-wide text-white/65">
          <span className="size-1.5 rounded-full bg-[#FFA51F]" />
          QUOTATIONS <span className="text-white/25">/</span> DELIVERY NOTES{" "}
          <span className="text-white/25">/</span> TAX INVOICES
        </div>
      </div>
    </div>
  );
}

export function LoginPage() {
  const auth = useAuth();
  const [mode, setMode] = useState<"signin" | "signup" | "recovery" | "update-password">(() =>
    typeof window !== "undefined" && new URLSearchParams(window.location.search).has("reset")
      ? "update-password"
      : "signin",
  );
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [emailError, setEmailError] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [formError, setFormError] = useState("");
  const [infoMessage, setInfoMessage] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setEmailError("");
    setPasswordError("");
    setFormError("");
    setInfoMessage("");

    const normalizedEmail = email.trim();
    let hasValidationError = false;

    if (mode !== "update-password" && !normalizedEmail) {
      setEmailError("Enter your email address.");
      hasValidationError = true;
    }

    if (mode !== "recovery" && !password) {
      setPasswordError("Enter your password.");
      hasValidationError = true;
    }

    if (mode === "signup" && !displayName.trim()) {
      setFormError("Enter your name.");
      hasValidationError = true;
    }
    if (mode === "signup" && password !== confirmPassword) {
      setFormError("Your passwords do not match.");
      hasValidationError = true;
    }
    if (mode === "update-password" && password !== confirmPassword) {
      setFormError("Your passwords do not match.");
      hasValidationError = true;
    }
    if (hasValidationError) return;

    setIsSubmitting(true);

    try {
      if (mode === "signin") {
        await signInWithPassword(normalizedEmail, password);
      } else if (mode === "signup") {
        const hasSession = await signUpWithPassword(normalizedEmail, password, displayName);
        setInfoMessage(
          hasSession
            ? "Your account is registered and awaiting administrator approval."
            : "Check your email to confirm your account. Approval is required before accessing company documents.",
        );
        setMode("signin");
      } else if (mode === "recovery") {
        await requestPasswordReset(normalizedEmail);
        setInfoMessage(
          "If an account exists for that address, a password reset link has been sent.",
        );
      } else {
        await updatePassword(password);
        window.history.replaceState({}, "", "/login");
        setMode("signin");
        setPassword("");
        setConfirmPassword("");
        setInfoMessage("Your password has been updated. Sign in with your new password.");
      }
    } catch (error) {
      setFormError(
        error instanceof Error
          ? error.message
          : "We couldn't complete your request. Please try again.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleGoogleSignIn() {
    setIsSubmitting(true);
    setFormError("");
    try {
      await signInWithGoogle();
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Google sign-in could not be started.");
      setIsSubmitting(false);
    }
  }

  return (
    <main className="grid min-h-screen bg-[#F4F6FA] lg:grid-cols-[minmax(0,1.04fr)_minmax(500px,0.96fr)]">
      <section className="relative hidden min-h-screen flex-col justify-between overflow-hidden bg-[linear-gradient(145deg,#142D70_0%,#10275F_42%,#0B1E4B_100%)] px-8 py-7 text-white lg:flex xl:px-12 xl:py-9">
        <div className="pointer-events-none absolute -right-40 -top-36 size-[460px] rounded-full border border-white/[0.07]" />
        <div className="pointer-events-none absolute -right-24 -top-20 size-[330px] rounded-full border border-white/[0.06]" />
        <div className="pointer-events-none absolute -bottom-44 -left-32 size-[520px] rounded-full border border-[#FFA51F]/10" />
        <div className="pointer-events-none absolute bottom-28 right-0 h-px w-32 bg-gradient-to-r from-transparent via-[#FFA51F]/65 to-transparent" />
        <div
          aria-hidden="true"
          className="login-bubble-field pointer-events-none absolute inset-0 overflow-hidden"
        >
          {LOGIN_BUBBLES.map((bubble) => (
            <span
              key={bubble.left}
              className="login-bubble"
              style={{
                left: bubble.left,
                top: bubble.top,
                width: bubble.size,
                height: bubble.size,
                animationDelay: bubble.delay,
                animationDuration: bubble.duration,
              }}
            />
          ))}
        </div>

        <header className="relative z-10 flex justify-center">
          <BrandLogo />
        </header>

        <div className="relative z-10 mx-auto w-full max-w-[570px] py-7 text-center xl:py-9">
          <h1 className="font-display text-3xl font-semibold uppercase leading-[1.12] tracking-[0.035em] xl:text-4xl">
            Admin Portal
          </h1>
          <p className="mx-auto mt-3 max-w-[440px] text-sm leading-6 text-white/60 xl:text-[15px]">
            Manage quotations, delivery notes and tax invoices in one place.
          </p>

          <DocumentIllustration />
        </div>

        <footer className="relative z-10 flex items-center justify-between border-t border-white/10 pt-5 text-[10px] uppercase tracking-[0.13em] text-white/45">
          <span>Built for better business</span>
          <span className="flex items-center gap-2">
            <ShieldCheck className="size-3.5 text-[#FFA51F]" aria-hidden="true" />
            Private workspace
          </span>
        </footer>
      </section>

      <section className="flex min-h-screen flex-col items-center justify-center px-5 py-6 sm:px-8 lg:px-8 xl:px-10">
        <div className="w-full max-w-[400px]">
          <div className="mb-4 flex justify-center lg:hidden">
            <BrandLogo />
          </div>
          <div className="mb-5 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#63708B]">
            <ShieldCheck className="size-4 text-[#142D70]" aria-hidden="true" />
            Secure document workspace
          </div>
          <div className="rounded-[18px] border border-[#E8ECF3] bg-white px-5 py-6 shadow-[0_24px_70px_rgba(20,45,112,0.09)] sm:px-7 sm:py-8">
            <div className="mb-6">
              <p className="mb-2 text-xs font-semibold uppercase tracking-[0.19em] text-[#FFA51F]">
                {mode === "signup"
                  ? "Create your account"
                  : mode === "recovery"
                    ? "Account recovery"
                    : mode === "update-password"
                      ? "Choose a new password"
                      : "Welcome back"}
              </p>
              <h2 className="font-display text-[28px] font-semibold leading-tight tracking-[0.01em] text-[#142D70] sm:text-[32px]">
                {mode === "signup"
                  ? "Join Document Studio"
                  : mode === "recovery"
                    ? "Reset your password"
                    : mode === "update-password"
                      ? "Update password"
                      : "Sign in to continue"}
              </h2>
              <p className="mt-2 text-sm leading-6 text-[#68758E]">
                {mode === "signup"
                  ? "Create an account. Company access is enabled after administrator approval."
                  : mode === "recovery"
                    ? "Enter the email address linked to your account."
                    : mode === "update-password"
                      ? "Choose a secure password for your account."
                      : "Sign in to access your Document Studio."}
              </p>
            </div>

            <form noValidate onSubmit={handleSubmit} className="space-y-5">
              {mode === "signup" && (
                <div>
                  <label
                    htmlFor="signup-name"
                    className="mb-2 block text-[13px] font-semibold text-[#24345B]"
                  >
                    Full name
                  </label>
                  <input
                    id="signup-name"
                    type="text"
                    autoComplete="name"
                    value={displayName}
                    onChange={(event) => setDisplayName(event.target.value)}
                    className="h-[46px] w-full rounded-xl border border-[#DDE3ED] bg-white px-3.5 text-sm text-[#142D70] outline-none focus:border-[#142D70] focus:ring-4 focus:ring-[#142D70]/[0.08]"
                  />
                </div>
              )}
              {mode !== "update-password" && (
                <div>
                  <label
                    htmlFor="login-email"
                    className="mb-2 block text-[13px] font-semibold text-[#24345B]"
                  >
                    Email address
                  </label>
                  <div
                    className={`flex h-[46px] items-center gap-3 rounded-xl border bg-white px-3.5 transition focus-within:border-[#142D70] focus-within:ring-4 focus-within:ring-[#142D70]/[0.08] ${
                      emailError ? "border-red-400" : "border-[#DDE3ED]"
                    }`}
                  >
                    <Mail className="size-[17px] shrink-0 text-[#8894A9]" aria-hidden="true" />
                    <input
                      id="login-email"
                      name="email"
                      type="email"
                      inputMode="email"
                      autoComplete="email"
                      placeholder="you@company.com"
                      value={email}
                      onChange={(event) => {
                        setEmail(event.target.value);
                        setEmailError("");
                      }}
                      aria-invalid={Boolean(emailError)}
                      aria-describedby={emailError ? "email-error" : undefined}
                      className="h-full min-w-0 flex-1 bg-transparent text-sm text-[#142D70] outline-none placeholder:text-[#A2ACBD]"
                    />
                  </div>
                  {emailError && (
                    <p id="email-error" className="mt-1.5 text-xs font-medium text-red-600">
                      {emailError}
                    </p>
                  )}
                </div>
              )}

              {mode !== "recovery" && (
                <div>
                  <label
                    htmlFor="login-password"
                    className="mb-2 block text-[13px] font-semibold text-[#24345B]"
                  >
                    {mode === "update-password" ? "New password" : "Password"}
                  </label>
                  <div
                    className={`flex h-[46px] items-center gap-3 rounded-xl border bg-white px-3.5 transition focus-within:border-[#142D70] focus-within:ring-4 focus-within:ring-[#142D70]/[0.08] ${
                      passwordError ? "border-red-400" : "border-[#DDE3ED]"
                    }`}
                  >
                    <LockKeyhole
                      className="size-[17px] shrink-0 text-[#8894A9]"
                      aria-hidden="true"
                    />
                    <input
                      id="login-password"
                      name="password"
                      type={showPassword ? "text" : "password"}
                      autoComplete={
                        mode === "signup" || mode === "update-password"
                          ? "new-password"
                          : "current-password"
                      }
                      placeholder="Enter your password"
                      value={password}
                      onChange={(event) => {
                        setPassword(event.target.value);
                        setPasswordError("");
                      }}
                      aria-invalid={Boolean(passwordError)}
                      aria-describedby={passwordError ? "password-error" : undefined}
                      className="h-full min-w-0 flex-1 bg-transparent text-sm text-[#142D70] outline-none placeholder:text-[#A2ACBD]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((visible) => !visible)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="grid size-8 shrink-0 place-items-center rounded-lg text-[#7C879C] transition hover:bg-[#F4F6FA] hover:text-[#142D70] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#142D70]"
                    >
                      {showPassword ? (
                        <EyeOff className="size-[17px]" aria-hidden="true" />
                      ) : (
                        <Eye className="size-[17px]" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  {passwordError && (
                    <p id="password-error" className="mt-1.5 text-xs font-medium text-red-600">
                      {passwordError}
                    </p>
                  )}
                </div>
              )}

              {(mode === "signup" || mode === "update-password") && (
                <div>
                  <label
                    htmlFor="confirm-password"
                    className="mb-2 block text-[13px] font-semibold text-[#24345B]"
                  >
                    Confirm password
                  </label>
                  <input
                    id="confirm-password"
                    type="password"
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    className="h-[46px] w-full rounded-xl border border-[#DDE3ED] bg-white px-3.5 text-sm text-[#142D70] outline-none focus:border-[#142D70] focus:ring-4 focus:ring-[#142D70]/[0.08]"
                  />
                </div>
              )}

              {mode === "signin" && (
                <div className="flex justify-end pt-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setMode("recovery");
                      setInfoMessage("");
                      setFormError("");
                    }}
                    className="text-[13px] font-semibold text-[#142D70] transition hover:text-[#FFA51F] focus-visible:outline-none focus-visible:underline"
                  >
                    Forgot password?
                  </button>
                </div>
              )}

              {infoMessage && (
                <p className="rounded-lg bg-[#F4F6FA] px-3 py-2.5 text-xs leading-5 text-[#56627A]">
                  {infoMessage}
                </p>
              )}
              {formError && (
                <p
                  role="alert"
                  className="rounded-lg border border-red-100 bg-red-50 px-3 py-2.5 text-xs leading-5 text-red-700"
                >
                  {formError}
                </p>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className="group flex h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#FFA51F] px-4 text-sm font-bold text-[#0B1E4B] shadow-[0_8px_18px_rgba(255,165,31,0.22)] transition hover:bg-[#FFB340] hover:shadow-[0_10px_24px_rgba(255,165,31,0.28)] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#FFA51F]/35 disabled:cursor-not-allowed disabled:opacity-70"
              >
                {isSubmitting ? (
                  <>
                    <span className="size-4 animate-spin rounded-full border-2 border-[#0B1E4B]/25 border-t-[#0B1E4B]" />
                    Working…
                  </>
                ) : (
                  <>
                    {mode === "signup"
                      ? "Create Account"
                      : mode === "recovery"
                        ? "Send Reset Link"
                        : mode === "update-password"
                          ? "Update Password"
                          : "Sign In"}
                    <ArrowRight
                      className="size-4 transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </>
                )}
              </button>

              {(mode === "signin" || mode === "signup") && (
                <>
                  <div className="flex items-center gap-3 text-[11px] text-[#8A95A8]">
                    <span className="h-px flex-1 bg-[#E8ECF3]" />
                    or continue with
                    <span className="h-px flex-1 bg-[#E8ECF3]" />
                  </div>
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => void handleGoogleSignIn()}
                    className="h-[46px] w-full rounded-xl border border-[#DDE3ED] bg-white text-sm font-semibold text-[#24345B] transition hover:bg-[#F7F9FD] disabled:opacity-60"
                  >
                    Continue with Google
                  </button>
                </>
              )}
              {auth.error && (
                <p
                  role="alert"
                  className="rounded-lg border border-red-100 bg-red-50 px-3 py-2.5 text-xs leading-5 text-red-700"
                >
                  {auth.error}
                </p>
              )}
              <p className="pt-1 text-center text-[11px] leading-5 text-[#8A95A8]">
                {mode === "signin" ? (
                  <>
                    New to Document Studio?{" "}
                    <button
                      type="button"
                      className="font-semibold text-[#142D70]"
                      onClick={() => setMode("signup")}
                    >
                      Create an account
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className="font-semibold text-[#142D70]"
                    onClick={() => {
                      setMode("signin");
                      setFormError("");
                      setInfoMessage("");
                    }}
                  >
                    Back to sign in
                  </button>
                )}
              </p>
            </form>
          </div>
        </div>

        <footer className="mt-8 text-center text-[11px] tracking-wide text-[#8A95A8]">
          © 2026 Document Studio. All rights reserved.
        </footer>
      </section>
    </main>
  );
}
