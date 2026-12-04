import { Link, useRouter, useRouterState } from "@tanstack/react-router";
import {
  ChartNoAxesCombined,
  Command,
  FileText,
  HardDrive,
  History,
  LayoutGrid,
  LogOut,
  Moon,
  Plus,
  Receipt,
  Search,
  SlidersHorizontal,
  Sun,
  Truck,
  Users,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { useAppPreferences, useSaveAppPreferences, useSettings } from "@/hooks/use-data";
import { SupabaseAuthPanel } from "./SupabaseAuthPanel";
import { signOut } from "@/services/auth";
import { GlobalSearch } from "./GlobalSearch";
import { NotificationCenter } from "./NotificationCenter";
import { DOC_ROUTES, type DocType } from "@/types";

type NavPath =
  | "/"
  | "/profit-loss"
  | "/quotation"
  | "/delivery-note"
  | "/tax-invoice"
  | "/financial-reports"
  | "/exports"
  | "/history"
  | "/team"
  | "/settings";

const NAV: Array<{
  label: string;
  items: Array<{ title: string; to: NavPath; icon: LucideIcon }>;
}> = [
  {
    label: "Main",
    items: [
      { title: "Dashboard", to: "/", icon: LayoutGrid },
      { title: "Profit & Loss", to: "/profit-loss", icon: ChartNoAxesCombined },
      { title: "Financial Reports", to: "/financial-reports", icon: ChartNoAxesCombined },
      { title: "Export Center", to: "/exports", icon: HardDrive },
    ],
  },
  {
    label: "Documents",
    items: [
      { title: "Quotation", to: "/quotation", icon: FileText },
      { title: "Delivery Note", to: "/delivery-note", icon: Truck },
      { title: "Tax Invoice", to: "/tax-invoice", icon: Receipt },
    ],
  },
  { label: "Records", items: [{ title: "Document History", to: "/history", icon: History }] },
  { label: "Management", items: [{ title: "Team", to: "/team", icon: Users }] },
  {
    label: "Settings",
    items: [{ title: "Company Settings", to: "/settings", icon: SlidersHorizontal }],
  },
];

const TAGLINE = "Quotations · Delivery Notes · Tax Invoices";

function AppSidebar() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const settings = useSettings();
  return (
    <Sidebar collapsible="offcanvas">
      <SidebarHeader className="border-b border-sidebar-border p-3">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-[104px] shrink-0 items-center justify-center overflow-hidden rounded-sm bg-card px-1.5">
            {settings.data?.logo ? (
              <img src={settings.data.logo} alt="" className="max-h-9 w-auto object-contain" />
            ) : (
              <span className="font-display text-sm font-semibold text-navy">DS</span>
            )}
          </div>
          <div className="min-w-0">
            <p className="truncate font-display text-[15px] font-semibold uppercase leading-5">
              Document Studio
            </p>
            <p className="truncate text-xs text-sidebar-foreground/70">{TAGLINE}</p>
          </div>
        </div>
      </SidebarHeader>
      <SidebarContent className="py-2">
        {NAV.map((group) => (
          <SidebarGroup key={group.label}>
            <SidebarGroupLabel className="text-sidebar-foreground/60">
              {group.label}
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map((item) => (
                  <SidebarMenuItem key={item.to}>
                    <SidebarMenuButton
                      asChild
                      isActive={pathname === item.to}
                      className="h-9 text-[15px] data-[active=true]:bg-primary data-[active=true]:text-primary-foreground data-[active=true]:hover:bg-primary"
                    >
                      <Link to={item.to}>
                        <item.icon />
                        <span>{item.title}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>
      <SidebarFooter className="border-t border-sidebar-border p-4">
        <div className="space-y-3">
          <SupabaseAuthPanel />
          <p className="flex items-start gap-2 text-xs leading-4 text-sidebar-foreground/70">
            <HardDrive className="mt-0.5 size-3.5 shrink-0" />
            Quotations, delivery notes and settings stay in this browser.
          </p>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const preferences = useAppPreferences();
  const savePreferences = useSaveAppPreferences();
  const [searchOpen, setSearchOpen] = useState(false);
  const [newDocumentOpen, setNewDocumentOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const docType = (["/quotation", "/delivery-note", "/tax-invoice"] as const).includes(
    pathname as "/quotation" | "/delivery-note" | "/tax-invoice",
  );

  useEffect(() => {
    document.documentElement.classList.toggle("dark", preferences.data?.theme === "dark");
  }, [preferences.data?.theme]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey) {
        if (event.key === "Escape") {
          setSearchOpen(false);
          setNewDocumentOpen(false);
          setShortcutsOpen(false);
        }
        return;
      }
      const key = event.key.toLowerCase();
      if (key === "k") {
        event.preventDefault();
        setSearchOpen(true);
      } else if (key === "n") {
        event.preventDefault();
        setNewDocumentOpen(true);
      } else if (key === "s" && docType) {
        event.preventDefault();
        window.dispatchEvent(new CustomEvent("document-studio:save"));
      } else if (key === "p" && docType) {
        event.preventDefault();
        window.dispatchEvent(new CustomEvent("document-studio:print"));
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [docType]);

  const toggleTheme = () => {
    if (!preferences.data) return;
    const previousTheme = preferences.data.theme;
    const next = {
      ...preferences.data,
      theme: previousTheme === "dark" ? ("light" as const) : ("dark" as const),
    };
    document.documentElement.classList.toggle("dark", next.theme === "dark");
    savePreferences.mutate(next, {
      onError: (error) => {
        document.documentElement.classList.toggle("dark", previousTheme === "dark");
        toast.error(error.message);
      },
    });
  };

  return (
    <SidebarProvider>
      <div className="flex min-h-screen w-full">
        <AppSidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex h-[68px] shrink-0 items-center gap-4 border-b-4 border-primary bg-navy px-4 text-navy-foreground sm:px-6">
            <div className="flex min-w-0 flex-1 items-center gap-4">
              <SidebarTrigger className="text-navy-foreground hover:bg-sidebar-accent hover:text-navy-foreground" />
              <div className="min-w-0">
                <p className="truncate font-display text-xl font-semibold uppercase leading-6">
                  Document Studio
                </p>
                <p className="truncate text-[13px] text-navy-foreground/80">{TAGLINE}</p>
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              className="hidden h-9 min-w-[170px] justify-between border-white/20 bg-white/5 px-3 text-navy-foreground hover:bg-white/10 hover:text-white sm:inline-flex"
              onClick={() => setSearchOpen(true)}
              aria-label="Search documents"
            >
              <span className="inline-flex items-center gap-2 text-sm text-navy-foreground/80">
                <Search className="size-4" /> Search
              </span>
              <kbd className="rounded border border-white/20 px-1.5 py-0.5 text-[10px]">Ctrl K</kbd>
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="shrink-0 text-navy-foreground hover:bg-white/10 hover:text-white sm:hidden"
              aria-label="Search documents"
              onClick={() => setSearchOpen(true)}
            >
              <Search />
            </Button>
            <NotificationCenter />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="shrink-0 text-navy-foreground hover:bg-white/10 hover:text-white"
              aria-label={`Switch to ${preferences.data?.theme === "dark" ? "light" : "dark"} mode`}
              onClick={toggleTheme}
              disabled={!preferences.data}
            >
              {preferences.data?.theme === "dark" ? <Sun /> : <Moon />}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="shrink-0 text-navy-foreground hover:bg-white/10 hover:text-white"
              aria-label="Keyboard shortcuts"
              onClick={() => setShortcutsOpen(true)}
            >
              <Command />
            </Button>
            <button
              type="button"
              onClick={async () => {
                try {
                  await signOut();
                  await router.navigate({ to: "/login" });
                } catch (error) {
                  toast.error(error instanceof Error ? error.message : "Could not sign out.");
                }
              }}
              className="inline-flex h-9 shrink-0 items-center gap-2 rounded-md px-3 text-sm font-medium text-navy-foreground/90 transition hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              aria-label="Sign out"
            >
              <LogOut className="size-4" aria-hidden="true" />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </header>
          <main className="min-w-0 flex-1 p-4 sm:p-7">{children}</main>
        </div>
      </div>
      <GlobalSearch open={searchOpen} onOpenChange={setSearchOpen} />
      <Dialog open={newDocumentOpen} onOpenChange={setNewDocumentOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>New document</DialogTitle>
            <DialogDescription>Choose the document type you want to create.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            {(["quotation", "delivery_note", "tax_invoice"] as const).map((type: DocType) => (
              <Button
                key={type}
                type="button"
                variant="outline"
                className="justify-start"
                onClick={() => {
                  setNewDocumentOpen(false);
                  if (pathname === DOC_ROUTES[type]) {
                    window.dispatchEvent(new CustomEvent("document-studio:new"));
                    return;
                  }
                  if (docType) {
                    window.dispatchEvent(new CustomEvent("document-studio:save-draft"));
                  }
                  void router.navigate({ to: DOC_ROUTES[type], search: {} });
                }}
              >
                <Plus /> New{" "}
                {type === "delivery_note"
                  ? "Delivery Note"
                  : type === "tax_invoice"
                    ? "Tax Invoice"
                    : "Quotation"}
              </Button>
            ))}
          </div>
        </DialogContent>
      </Dialog>
      <Dialog open={shortcutsOpen} onOpenChange={setShortcutsOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Keyboard shortcuts</DialogTitle>
            <DialogDescription>Work faster across Document Studio.</DialogDescription>
          </DialogHeader>
          <dl className="space-y-3 text-sm">
            {[
              ["Ctrl + K", "Open global document search"],
              ["Ctrl + N", "Start a new document"],
              ["Ctrl + S", "Save the current document"],
              ["Ctrl + P", "Open the PDF / print workflow"],
              ["Esc", "Close the current dialog or overlay"],
            ].map(([shortcut, label]) => (
              <div key={shortcut} className="flex items-center justify-between gap-4">
                <dt>{label}</dt>
                <dd>
                  <kbd className="rounded border bg-muted px-2 py-1 font-mono text-xs">
                    {shortcut}
                  </kbd>
                </dd>
              </div>
            ))}
          </dl>
        </DialogContent>
      </Dialog>
    </SidebarProvider>
  );
}
