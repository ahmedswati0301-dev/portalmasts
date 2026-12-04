import { createFileRoute } from "@tanstack/react-router";
import { LoginPage } from "@/components/auth/LoginPage";

export const Route = createFileRoute("/login")({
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
