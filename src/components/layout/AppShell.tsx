import { Link, useRouter, useRouterState } from "@tanstack/react-router";
import {
  ChartNoAxesCombined,
  ClipboardList,
  Command,
  FileText,
  HardDrive,
  History,
  LayoutGrid,
  ListTodo,
  Moon,
  Plus,
  Receipt,
  Search,
  SlidersHorizontal,
  Sun,
  Truck,
  UserRound,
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
import { useAuth } from "@/hooks/auth-context";
import { useAppPreferences, useSaveAppPreferences, useUserProfile } from "@/hooks/use-data";
import { SupabaseAuthPanel } from "./SupabaseAuthPanel";
import { GlobalSearch } from "./GlobalSearch";
import { NotificationCenter } from "./NotificationCenter";
import { PortalAssistant } from "./PortalAssistant";
import { DailyBusinessBrief } from "@/components/dashboard/DailyBusinessBrief";
import { DOC_ROUTES, type DocType } from "@/types";
import { MemberLocationWeather } from "./MemberLocationWeather";

type NavPath =
  | "/"
  | "/profit-loss"
  | "/daily-tasks"
  | "/grn&invoicesupdated"
  | "/quotation"
  | "/delivery-note"
  | "/tax-invoice"
  | "/statement-of-account"
  | "/financial-reports"
  | "/exports"
  | "/history"
  | "/team"
  | "/settings"
  | "/profile";

const NAV: Array<{
  label: string;
  items: Array<{ title: string; to: NavPath; icon: LucideIcon }>;
}> = [
  {
    label: "Main",
    items: [
      { title: "Dashboard", to: "/", icon: LayoutGrid },
      { title: "Profit & Loss", to: "/profit-loss", icon: ChartNoAxesCombined },
      { title: "Daily Tasks", to: "/daily-tasks", icon: ListTodo },
      { title: "Financial Reports", to: "/financial-reports", icon: ChartNoAxesCombined },
      { title: "GRN & Invoices", to: "/grn&invoicesupdated", icon: ClipboardList },
      { title: "Export Center", to: "/exports", icon: HardDrive },
    ],
  },
  {
    label: "Documents",
    items: [
      { title: "Quotation", to: "/quotation", icon: FileText },
      { title: "Delivery Note", to: "/delivery-note", icon: Truck },
      { title: "Tax Invoice", to: "/tax-invoice", icon: Receipt },
      { title: "Statement of Account", to: "/statement-of-account", icon: FileText },
    ],
  },
  { label: "Records", items: [{ title: "Document History", to: "/history", icon: History }] },
  {
    label: "Management",
    items: [
      { title: "Team", to: "/team", icon: Users },
      { title: "My Profile", to: "/profile", icon: UserRound },
    ],
  },
  {
    label: "Settings",
    items: [{ title: "Company Settings", to: "/settings", icon: SlidersHorizontal }],
  },
];

function AppSidebar() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  return (
    <Sidebar collapsible="offcanvas" className="border-r border-sidebar-border/80">
      <SidebarHeader className="border-b border-sidebar-border/80 px-3 py-4">
        <div className="flex items-center justify-center">
          <img
            src="/brand/mas-tech-sidebar.png"
            alt="MAS Tech L.L.C. company logo"
            className="h-32 w-full object-contain drop-shadow-[0_8px_18px_rgba(0,0,0,0.35)]"
          />
        </div>
      </SidebarHeader>
      <SidebarContent className="py-2">
        {NAV.map((group) => (
          <SidebarGroup key={group.label} className="px-2">
            <SidebarGroupLabel className="px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-sidebar-foreground/55">
              {group.label}
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map((item) => (
                  <SidebarMenuItem key={item.to}>
                    <SidebarMenuButton
                      asChild
                      isActive={pathname === item.to}
                      className="h-10 rounded-xl px-3 text-sm font-medium transition-colors data-[active=true]:bg-primary data-[active=true]:text-primary-foreground data-[active=true]:shadow-sm data-[active=true]:hover:bg-primary"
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
        <SupabaseAuthPanel />
      </SidebarFooter>
    </Sidebar>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const { session } = useAuth();
  const user = session?.user;
  const profile = useUserProfile(user?.id ?? "");
  const preferences = useAppPreferences();
  const savePreferences = useSaveAppPreferences();
  const [searchOpen, setSearchOpen] = useState(false);
  const [newDocumentOpen, setNewDocumentOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const docType = (["/quotation", "/delivery-note", "/tax-invoice"] as const).includes(
    pathname as "/quotation" | "/delivery-note" | "/tax-invoice",
  );
  const metadata = user?.user_metadata;
  const profileName =
    profile.data?.fullName ||
    [
      metadata?.["display_name"],
      metadata?.["full_name"],
      metadata?.["name"],
      user?.email?.split("@")[0],
    ]
      .find((candidate): candidate is string => typeof candidate === "string" && !!candidate.trim())
      ?.trim() ||
    "My profile";
  const profileInitials =
    profileName
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0] ?? "")
      .join("")
      .toUpperCase() || "U";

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
          <header
            data-app-header
            className="flex min-h-16 flex-wrap items-center gap-3 border-b-2 border-primary bg-navy px-4 py-2 text-navy-foreground shadow-sm sm:px-6 xl:flex-nowrap xl:gap-1.5 xl:px-4"
          >
            <div className="flex min-w-0 flex-1 items-center gap-4 xl:w-[166px] xl:flex-none xl:gap-3">
              <SidebarTrigger className="text-navy-foreground hover:bg-sidebar-accent hover:text-navy-foreground" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-display text-xl font-semibold uppercase leading-6">
                  Welcome back
                </p>
              </div>
            </div>
            <MemberLocationWeather className="order-last w-full border-t border-white/10 pt-2 xl:order-none xl:w-[464px] xl:border-0 xl:pt-0" />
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
            <Link
              to="/profile"
              className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-full border border-white/30 bg-white/10 text-xs font-semibold text-navy-foreground transition hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              aria-label={`Open profile for ${profileName}`}
              title={profileName}
            >
              {profile.data?.photo ? (
                <img src={profile.data.photo} alt="" className="size-full object-cover" />
              ) : (
                profileInitials
              )}
            </Link>
          </header>
          <main className="min-w-0 flex-1 p-4 sm:p-7">{children}</main>
        </div>
      </div>
      <GlobalSearch open={searchOpen} onOpenChange={setSearchOpen} />
      {user?.id && <DailyBusinessBrief userId={user.id} />}
      <PortalAssistant />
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
            <Button
              type="button"
              variant="outline"
              className="justify-start"
              onClick={() => {
                setNewDocumentOpen(false);
                void router.navigate({ to: "/statement-of-account" });
              }}
            >
              <Plus /> New Statement of Account
            </Button>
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
