import { QueryClient } from "@tanstack/react-query";
import { createRouter, rootRouteId } from "@tanstack/react-router";
import { afterEach, describe, expect, it } from "vitest";

import { routeTree } from "@/routeTree.gen";
import { signIn, signOut } from "@/services/temporary-auth";

// Match routes without running loaders or rendering: loaders may need a server or
// network the test run lacks, and jsdom never loads the stylesheets React waits on.
describe("App routing", () => {
  afterEach(() => {
    signOut();
  });

  it("matches a page for / instead of falling back to not found", () => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });

    const matches = router.matchRoutes("/");

    expect(matches.at(-1)?.routeId).not.toBe(rootRouteId);
  });

  it("redirects unauthenticated visits to protected pages to login", async () => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });

    await router.navigate({ to: "/quotation" });

    expect(router.state.location.pathname).toBe("/login");
  });

  it("redirects authenticated visits from login to the dashboard", async () => {
    signIn({ email: "someone", password: "anything", rememberMe: false });
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });

    await router.navigate({ to: "/login" });

    expect(router.state.location.pathname).toBe("/");
  });
});
