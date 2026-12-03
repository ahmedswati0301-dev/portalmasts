const SESSION_KEY = "document-studio-authenticated";
const REMEMBERED_EMAIL_KEY = "document-studio-remembered-email";

export type SignInInput = {
  email: string;
  password: string;
  rememberMe: boolean;
};

export function signIn({ email, password, rememberMe }: SignInInput): void {
  const normalizedEmail = email.trim();

  if (!normalizedEmail || !password) {
    throw new Error("Enter both your email address and password.");
  }

  if (typeof window === "undefined") {
    throw new Error("Sign in is only available in a browser.");
  }

  window.localStorage.removeItem(SESSION_KEY);
  window.sessionStorage.removeItem(SESSION_KEY);

  if (rememberMe) {
    window.localStorage.setItem(SESSION_KEY, "true");
    window.localStorage.setItem(REMEMBERED_EMAIL_KEY, normalizedEmail);
  } else {
    window.localStorage.removeItem(REMEMBERED_EMAIL_KEY);
    window.sessionStorage.setItem(SESSION_KEY, "true");
  }
}

export function signOut(): void {
  if (typeof window === "undefined") return;

  window.localStorage.removeItem(SESSION_KEY);
  window.sessionStorage.removeItem(SESSION_KEY);
}

export function isAuthenticated(): boolean {
  if (typeof window === "undefined") return false;

  return (
    window.localStorage.getItem(SESSION_KEY) === "true" ||
    window.sessionStorage.getItem(SESSION_KEY) === "true"
  );
}

export function getRememberedEmail(): string {
  if (typeof window === "undefined") return "";

  return window.localStorage.getItem(REMEMBERED_EMAIL_KEY) ?? "";
}
