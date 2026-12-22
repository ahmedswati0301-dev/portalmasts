import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
  useNavigate,
  useRouterState,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { AppShell } from "@/components/layout/AppShell";
import { LoginPage } from "@/components/auth/LoginPage";
import { Toaster } from "@/components/ui/sonner";
import { toast } from "sonner";
import { useAuth } from "@/hooks/auth-context";
import { AuthProvider } from "@/hooks/use-auth";
import { canAccessApplication, signOut } from "@/services/auth";

const GOOGLE_TAG_MANAGER_ID = "GTM-KFKCP92Q";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  shouldReload: true,
  head: () => ({
    // Replace these placeholders with the app's name and description when first building the app.
    // Each content route, / included, must still set its own head(). Never add og:image or
    // twitter:image here: every page without its own would inherit the root's preview image.
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Document Studio" },
      {
        name: "description",
        content:
          "Create quotations, delivery notes and tax invoices, with live PDF previews and profit & loss reporting.",
      },
      { property: "og:title", content: "Document Studio" },
      {
        property: "og:description",
        content:
          "Create quotations, delivery notes and tax invoices, with live PDF previews and profit & loss reporting.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "icon", href: "/favicon.png", type: "image/png", sizes: "512x512" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Barlow:wght@400;500;600;700&family=Oswald:wght@500;600;700&display=swap",
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
})(window,document,'script','dataLayer','${GOOGLE_TAG_MANAGER_ID}');`,
          }}
        />
        <HeadContent />
        <script
          type="text/javascript"
          dangerouslySetInnerHTML={{
            __html:
              '(function(c,l,a,r,i,t,y){c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);})(window,document,"clarity","script","zwuu5hwrpe");',
          }}
        />
      </head>
      <body>
        <noscript>
          <iframe
            src={`https://www.googletagmanager.com/ns.html?id=${GOOGLE_TAG_MANAGER_ID}`}
            title="Google Tag Manager"
            height="0"
            width="0"
            style={{ display: "none", visibility: "hidden" }}
          />
        </noscript>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <AuthenticatedRoutes />
      </AuthProvider>
      <Toaster position="top-right" richColors />
    </QueryClientProvider>
  );
}

function AuthLoading({ message = "Verifying your account…" }: { message?: string }) {
  return (
    <main className="auth-loading" role="status" aria-live="polite" aria-busy="true">
      <div className="auth-loading__glow auth-loading__glow--green" aria-hidden="true" />
      <div className="auth-loading__glow auth-loading__glow--blue" aria-hidden="true" />
      <div className="auth-loading__content">
        <div className="auth-loading__emblem" aria-hidden="true">
          <span className="auth-loading__ring auth-loading__ring--outer" />
          <span className="auth-loading__ring auth-loading__ring--middle" />
          <span className="auth-loading__ring auth-loading__ring--inner" />
          <span className="auth-loading__logo">
            <img src="/brand/mas-tech-sidebar.png" alt="" />
          </span>
        </div>
        <p className="auth-loading__message">{message}</p>
        <p className="auth-loading__detail">Preparing your secure workspace</p>
        <div className="auth-loading__progress" aria-hidden="true">
          <span />
        </div>
        <p className="auth-loading__brand">
          MAS TECH L.L.C. <span>·</span> DOCUMENT STUDIO
        </p>
      </div>
    </main>
  );
}

function AuthNotice({
  title,
  description,
  email,
  error,
  retry,
}: {
  title: string;
  description: string;
  email?: string | undefined;
  error?: string | null;
  retry?: () => void;
}) {
  const navigate = useNavigate();
  return (
    <main className="grid min-h-screen place-items-center bg-[#F4F6FA] px-5 py-10">
      <section className="w-full max-w-lg rounded-2xl border border-[#E8ECF3] bg-white p-8 text-center shadow-[0_24px_70px_rgba(20,45,112,0.09)]">
        <div className="mx-auto grid size-14 place-items-center rounded-full bg-[#FFF2DB] text-2xl font-bold text-[#142D70]">
          !
        </div>
        <h1 className="mt-5 font-display text-2xl font-semibold text-[#142D70]">{title}</h1>
        <p className="mt-3 text-sm leading-6 text-[#68758E]">{description}</p>
        {email && <p className="mt-2 text-sm font-semibold text-[#142D70]">{email}</p>}
        {error && (
          <p
            role="alert"
            className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-left text-xs text-red-700"
          >
            {error}
          </p>
        )}
        <div className="mt-6 flex justify-center gap-3">
          {retry && (
            <button
              type="button"
              onClick={retry}
              className="rounded-lg bg-[#142D70] px-4 py-2 text-sm font-semibold text-white"
            >
              Try again
            </button>
          )}
          <button
            type="button"
            onClick={async () => {
              try {
                await signOut();
                await navigate({ to: "/login" });
              } catch (reason) {
                toast.error(reason instanceof Error ? reason.message : "Could not sign out.");
              }
            }}
            className="rounded-lg border border-[#DDE3ED] px-4 py-2 text-sm font-semibold text-[#142D70]"
          >
            Sign out
          </button>
        </div>
      </section>
    </main>
  );
}

function AuthenticatedRoutes() {
  const auth = useAuth();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const search = useRouterState({ select: (state) => state.location.searchStr });
  const isLoginPage = pathname === "/login";
  const isPasswordRecovery = isLoginPage && new URLSearchParams(search).has("reset");

  useEffect(() => {
    if (
      !auth.loading &&
      auth.session &&
      auth.access?.approvalStatus === "approved" &&
      isLoginPage
    ) {
      void navigate({ to: "/" });
    } else if (!auth.loading && !auth.session && !isLoginPage) {
      void navigate({ to: "/login" });
    }
  }, [auth.loading, auth.session, auth.access, isLoginPage, navigate]);

  if (!auth.configured) {
    return isLoginPage ? (
      <Outlet />
    ) : (
      <AuthNotice
        title="Authentication is not configured"
        description="Set the Supabase project URL and public anon key to continue."
      />
    );
  }
  if (isPasswordRecovery && auth.session && !auth.loading) return <Outlet />;
  if (auth.loading) return <AuthLoading />;
  if (auth.error) {
    return (
      <AuthNotice
        title="We couldn't verify your access"
        description="Access remains blocked until your account status can be verified."
        error={auth.error}
        retry={() => void auth.refreshAccess()}
      />
    );
  }
  if (!auth.session) return isLoginPage ? <Outlet /> : <LoginPage />;

  if (!auth.access || auth.access.approvalStatus === "pending") {
    return (
      <AuthNotice
        title="Approval pending"
        description="Your account is registered. An administrator must approve your access before you can open company documents."
        email={auth.session.user.email}
      />
    );
  }
  if (auth.access.approvalStatus === "rejected") {
    return (
      <AuthNotice
        title="Access not approved"
        description="An administrator has declined this account. Company documents remain unavailable."
        email={auth.session.user.email}
      />
    );
  }
  if (auth.access.approvalStatus === "suspended") {
    return (
      <AuthNotice
        title="Account suspended"
        description="This account is currently suspended. Contact a company administrator for assistance."
        email={auth.session.user.email}
      />
    );
  }
  if (!canAccessApplication(auth.access)) {
    return (
      <AuthNotice
        title="Access unavailable"
        description="Your company membership could not be verified. No company data has been loaded."
      />
    );
  }
  if (isLoginPage) return <AuthLoading message="Opening your workspace…" />;
  return (
    <AppShell>
      <Outlet />
    </AppShell>
  );
}
