import { afterEach, describe, expect, it } from "vitest";
import { getRememberedEmail, isAuthenticated, signIn, signOut } from "@/services/temporary-auth";

describe("temporary authentication", () => {
  afterEach(() => {
    signOut();
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  it("remembers a session and email when Remember me is enabled", () => {
    signIn({ email: "hello@company.test", password: "anything", rememberMe: true });

    expect(isAuthenticated()).toBe(true);
    expect(window.localStorage.getItem("document-studio-authenticated")).toBe("true");
    expect(window.sessionStorage.getItem("document-studio-authenticated")).toBeNull();
    expect(getRememberedEmail()).toBe("hello@company.test");
  });

  it("keeps an unremembered session in session storage and clears it on sign out", () => {
    signIn({ email: "not-an-email", password: "anything", rememberMe: false });

    expect(isAuthenticated()).toBe(true);
    expect(window.localStorage.getItem("document-studio-authenticated")).toBeNull();
    expect(window.sessionStorage.getItem("document-studio-authenticated")).toBe("true");

    signOut();

    expect(isAuthenticated()).toBe(false);
  });

  it("rejects empty credentials but accepts any non-empty combination", () => {
    expect(() => signIn({ email: "  ", password: "anything", rememberMe: false })).toThrow(
      "Enter both your email address and password.",
    );
    expect(() => signIn({ email: "someone", password: "", rememberMe: false })).toThrow(
      "Enter both your email address and password.",
    );

    signIn({ email: "someone", password: "anything", rememberMe: false });
    expect(isAuthenticated()).toBe(true);
  });
});
