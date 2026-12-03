import { createFileRoute, redirect } from "@tanstack/react-router";
import { LoginPage } from "@/components/auth/LoginPage";
import { isAuthenticated } from "@/services/temporary-auth";

export const Route = createFileRoute("/login")({
  beforeLoad: () => {
    if (isAuthenticated()) {
      throw redirect({ to: "/" });
    }
  },
  head: () => ({
    meta: [
      { title: "Sign in — Document Studio" },
      {
        name: "description",
        content: "Sign in to your Document Studio business document workspace.",
      },
    ],
  }),
  component: LoginPage,
});
