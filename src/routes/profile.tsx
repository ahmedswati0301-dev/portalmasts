import { createFileRoute, useRouter } from "@tanstack/react-router";
import {
  Building2,
  BriefcaseBusiness,
  Camera,
  Check,
  Download,
  Globe,
  LogOut,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Save,
  Upload,
  UserRound,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Field, PageTitle, SectionCard } from "@/components/common/ui";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/hooks/auth-context";
import { useSaveUserProfile, useSettings, useUserProfile } from "@/hooks/use-data";
import { signOut } from "@/services/auth";
import { imageFileToDataUrl } from "@/services/images";
import { getProfileBioTemplate, getProfileContent } from "@/services/profile-content";
import { buildProfilePortfolioPdf } from "@/services/pdf/profile-portfolio";
import { downloadBlob } from "@/services/pdf/generate";
import { PROFILE_DESIGNATIONS, type ProfileDesignation, type ProfileSettings } from "@/types";

export const Route = createFileRoute("/profile")({
  head: () => ({
    meta: [
      { title: "My Profile — Document Studio" },
      {
        name: "description",
        content: "Manage your name, role, contact details and profile photo.",
      },
      { property: "og:title", content: "My Profile — Document Studio" },
      {
        property: "og:description",
        content: "Manage your Document Studio profile.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ProfilePage,
});

function ProfilePage() {
  const router = useRouter();
  const { session } = useAuth();
  const user = session?.user;
  const profile = useUserProfile(user?.id ?? "");
  const company = useSettings();
  const save = useSaveUserProfile(user?.id ?? "");
  const photoInput = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState<ProfileSettings | null>(null);
  const [formUserId, setFormUserId] = useState<string | null>(null);
  const [draft, setDraft] = useState<ProfileSettings | null>(null);
  const [editOpen, setEditOpen] = useState(false);

  const metadata = user?.user_metadata;
  const accountName =
    [
      metadata?.["display_name"],
      metadata?.["full_name"],
      metadata?.["name"],
      user?.email?.split("@")[0],
    ]
      .find((candidate): candidate is string => typeof candidate === "string" && !!candidate.trim())
      ?.trim() ?? "Your name";

  useEffect(() => {
    if (user && profile.data && formUserId !== user.id) {
      setForm({
        ...profile.data,
        fullName: profile.data.fullName || accountName,
        bio: profile.data.bio || getProfileBioTemplate(profile.data.designation),
      });
      setFormUserId(user.id);
    }
  }, [accountName, formUserId, profile.data, user]);

  const saveProfile = () => {
    if (!user || !draft) return;
    const fullName = draft.fullName.trim();
    if (!fullName) {
      toast.error("Enter your name.");
      return;
    }
    if (!draft.designation) {
      toast.error("Choose your designation.");
      return;
    }

    save.mutate(
      {
        ...draft,
        fullName,
        phone: draft.phone.trim(),
        bio: draft.bio.trim(),
        skills: draft.skills.trim(),
        experience: draft.experience.trim(),
        education: draft.education.trim(),
        certifications: draft.certifications.trim(),
      },
      {
        onSuccess: (saved) => {
          setForm(saved);
          setDraft(null);
          setEditOpen(false);
          toast.success("Your profile has been saved in this browser.");
        },
        onError: (error) => toast.error(error.message),
      },
    );
  };

  const downloadCv = async () => {
    if (!form || !user) return;
    if (!company.data) {
      toast.error("Company details are not ready. Try again in a moment.");
      return;
    }
    try {
      const pdf = await buildProfilePortfolioPdf(form, user.email ?? "", company.data);
      const filename =
        form.fullName
          .trim()
          .replace(/[^\w-]+/g, "-")
          .toLowerCase() || "team-member";
      downloadBlob(pdf, `${filename}-cv.pdf`);
      toast.success("Your CV has been downloaded.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The portfolio could not be created.");
    }
  };
  if (profile.isError) {
    return (
      <div className="space-y-5">
        <PageTitle icon={UserRound}>My Profile</PageTitle>
        <p role="alert" className="text-sm text-destructive">
          {profile.error.message}
        </p>
      </div>
    );
  }

  if (!user || profile.isLoading || !form || formUserId !== user.id) {
    return (
      <div className="space-y-5">
        <PageTitle icon={UserRound}>My Profile</PageTitle>
        <p className="text-sm text-muted-foreground">Loading your profile…</p>
      </div>
    );
  }

  const initials =
    form.fullName
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0] ?? "")
      .join("")
      .toUpperCase() || "U";
  const profileContent = getProfileContent(form.designation);

  const updateDraft = (patch: Partial<ProfileSettings>) =>
    setDraft((current) => (current ? { ...current, ...patch } : current));

  const setDesignation = (value: string) => {
    if (!draft) return;
    const designation = PROFILE_DESIGNATIONS.find((item) => item === value) ?? "";
    const previousTemplate = getProfileBioTemplate(draft.designation);
    const bio =
      !draft.bio.trim() || draft.bio === previousTemplate
        ? getProfileBioTemplate(designation)
        : draft.bio;
    setDraft({ ...draft, designation, bio });
  };

  const editProfile = () => {
    setDraft({ ...form });
    setEditOpen(true);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageTitle
        icon={UserRound}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={async () => {
                try {
                  await signOut();
                  await router.navigate({ to: "/login" });
                } catch (error) {
                  toast.error(error instanceof Error ? error.message : "Could not sign out.");
                }
              }}
            >
              <LogOut /> Sign out
            </Button>
            <Button type="button" variant="outline" onClick={downloadCv} disabled={!company.data}>
              <Download /> Download CV
            </Button>
            <Button type="button" onClick={editProfile}>
              <Pencil /> Edit profile
            </Button>
          </div>
        }
      >
        My Profile
      </PageTitle>
      <p className="-mt-3 text-sm text-muted-foreground">
        Manage your professional profile, CV details, company information and contributions.
      </p>

      <section className="relative isolate overflow-hidden rounded-3xl border border-navy/10 bg-gradient-to-br from-navy via-[#193E79] to-[#10274F] p-6 text-navy-foreground shadow-xl sm:p-9">
        <div className="pointer-events-none absolute -right-20 -top-28 -z-10 size-80 rounded-full bg-sky-300/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-28 left-1/3 -z-10 size-72 rounded-full bg-primary/10 blur-3xl" />
        <div className="flex flex-col gap-7 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-5">
            <div className="relative grid size-24 shrink-0 place-items-center overflow-hidden rounded-full border-2 border-white/30 bg-white/10 text-3xl font-semibold shadow-lg ring-4 ring-white/5 sm:size-28">
              {form.photo ? (
                <img
                  src={form.photo}
                  alt={`${form.fullName}'s profile`}
                  className="size-full object-cover"
                />
              ) : (
                initials
              )}
            </div>
            <div className="min-w-0">
              <p className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-white/80">
                <Check className="size-3.5 text-emerald-300" aria-hidden="true" />
                Account profile
              </p>
              <h2 className="mt-3 truncate font-display text-3xl font-semibold sm:text-4xl">
                {form.fullName}
              </h2>
              <p className="mt-1 flex items-center gap-2 text-sm text-white/75">
                <BriefcaseBusiness className="size-4 shrink-0" aria-hidden="true" />
                {form.designation || "Choose your designation"}
              </p>
              <p className="mt-1 flex items-center gap-2 truncate text-sm text-white/65">
                <Mail className="size-4 shrink-0" aria-hidden="true" />
                {user.email ?? "No email address"}
              </p>
              {form.phone && (
                <p className="mt-1 flex items-center gap-2 text-sm text-white/65">
                  <Phone className="size-4 shrink-0" aria-hidden="true" />
                  {form.phone}
                </p>
              )}
            </div>
          </div>
          <div className="flex w-fit items-center gap-2 rounded-full border border-emerald-300/20 bg-emerald-300/10 px-3.5 py-2 text-xs font-medium text-emerald-100">
            <span className="size-2 rounded-full bg-emerald-300 shadow-[0_0_12px_rgba(110,231,183,0.8)]" />
            Signed in
          </div>
        </div>
      </section>

      <div className="grid items-stretch gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(280px,0.85fr)]">
        <SectionCard title="About me" className="overflow-hidden rounded-2xl">
          <p className="text-sm leading-7 text-muted-foreground">
            {form.bio || "Edit your profile to add a professional introduction."}
          </p>
        </SectionCard>

        <SectionCard title="Professional strengths" className="overflow-hidden rounded-2xl">
          {profileContent ? (
            <ul className="space-y-3">
              {profileContent.strengths.map((strength) => (
                <li key={strength} className="flex items-start gap-3 text-sm text-foreground">
                  <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-success/10 text-success">
                    <Check className="size-3" aria-hidden="true" />
                  </span>
                  <span>{strength}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">
              {form.designation
                ? "This saved designation is no longer available. Edit your profile to choose a current designation."
                : "Choose a designation to add relevant professional strengths."}
            </p>
          )}
        </SectionCard>
      </div>

      <SectionCard title="Company details" className="overflow-hidden rounded-2xl">
        {company.isError ? (
          <p role="alert" className="text-sm text-destructive">
            {company.error.message}
          </p>
        ) : !company.data ? (
          <p className="text-sm text-muted-foreground">Loading company details…</p>
        ) : (
          <div className="space-y-5">
            <div className="flex flex-col gap-4 rounded-2xl border border-primary/15 bg-gradient-to-r from-primary/[0.1] via-primary/[0.035] to-card p-5 sm:flex-row sm:items-center">
              <div className="grid size-20 shrink-0 place-items-center rounded-xl border border-border/70 bg-card p-2 shadow-sm">
                {company.data.logo ? (
                  <img
                    src={company.data.logo}
                    alt={`${company.data.name} logo`}
                    className="max-h-full max-w-full object-contain"
                  />
                ) : (
                  <Building2 className="size-9 text-primary" aria-hidden="true" />
                )}
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                  Your company
                </p>
                <h2 className="mt-1 break-words font-display text-2xl font-semibold text-navy">
                  {company.data.name}
                </h2>
                {company.data.nameArabic && (
                  <p dir="rtl" className="mt-1 w-fit text-sm text-muted-foreground">
                    {company.data.nameArabic}
                  </p>
                )}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {[
                { label: "Address", value: company.data.address, icon: MapPin },
                { label: "Phone", value: company.data.phone, icon: Phone },
                { label: "Company email", value: company.data.email, icon: Mail },
                { label: "Website", value: company.data.website, icon: Globe },
                { label: "TRN", value: company.data.trn, icon: Building2 },
                { label: "Supplier number", value: company.data.supplierNo, icon: Building2 },
              ].map(({ label, value, icon: Icon }) => (
                <div
                  key={label}
                  className="flex min-w-0 items-start gap-3 rounded-xl border border-border/70 bg-background/70 p-3.5"
                >
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-navy">
                    <Icon className="size-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                      {label}
                    </p>
                    <p className="mt-1 break-words text-sm font-medium text-foreground">
                      {value || "Not set"}
                    </p>
                  </div>
                </div>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              Company details and logo are managed in Company Settings and included in your CV.
            </p>
          </div>
        )}
      </SectionCard>

      <Dialog
        open={editOpen}
        onOpenChange={(open) => {
          setEditOpen(open);
          setDraft(open ? { ...form } : null);
        }}
      >
        <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="font-display uppercase text-navy">Edit profile</DialogTitle>
            <DialogDescription>
              Add your contact details, career history and qualifications for your CV.
            </DialogDescription>
          </DialogHeader>
          {draft && (
            <form
              className="space-y-5"
              onSubmit={(event) => {
                event.preventDefault();
                saveProfile();
              }}
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Full name" htmlFor="profile-name">
                  <Input
                    id="profile-name"
                    autoComplete="name"
                    required
                    maxLength={120}
                    value={draft.fullName}
                    onChange={(event) => updateDraft({ fullName: event.target.value })}
                  />
                </Field>
                <Field label="Designation" htmlFor="profile-designation">
                  <select
                    id="profile-designation"
                    required
                    value={draft.designation}
                    onChange={(event) => setDesignation(event.target.value)}
                    className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground outline-none transition focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <option value="">Choose your designation</option>
                    {PROFILE_DESIGNATIONS.map((designation: ProfileDesignation) => (
                      <option key={designation} value={designation}>
                        {designation}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Account email" htmlFor="profile-email">
                  <Input id="profile-email" type="email" value={user.email ?? ""} readOnly />
                  <p className="text-xs text-muted-foreground">Managed by your sign-in account.</p>
                </Field>
                <Field label="Phone number (optional)" htmlFor="profile-phone">
                  <Input
                    id="profile-phone"
                    type="tel"
                    autoComplete="tel"
                    maxLength={30}
                    value={draft.phone}
                    onChange={(event) => updateDraft({ phone: event.target.value })}
                  />
                </Field>
                <Field label="About me" htmlFor="profile-bio" className="sm:col-span-2">
                  <Textarea
                    id="profile-bio"
                    rows={5}
                    maxLength={700}
                    value={draft.bio}
                    onChange={(event) => updateDraft({ bio: event.target.value })}
                    placeholder="Write a short professional introduction…"
                  />
                  <p className="text-xs text-muted-foreground">
                    {draft.bio.length}/700 characters. A role-based introduction is suggested for
                    you.
                  </p>
                </Field>
                <Field label="Skills" htmlFor="profile-skills" className="sm:col-span-2">
                  <Textarea
                    id="profile-skills"
                    rows={3}
                    maxLength={3000}
                    value={draft.skills}
                    onChange={(event) => updateDraft({ skills: event.target.value })}
                    placeholder="Add relevant skills, one per line."
                  />
                </Field>
                <Field
                  label="Work experience"
                  htmlFor="profile-experience"
                  className="sm:col-span-2"
                >
                  <Textarea
                    id="profile-experience"
                    rows={5}
                    maxLength={5000}
                    value={draft.experience}
                    onChange={(event) => updateDraft({ experience: event.target.value })}
                    placeholder={
                      "Job title | Company | Dates\nResponsibilities and measurable achievements"
                    }
                  />
                  <p className="text-xs text-muted-foreground">
                    Add each role with its company, dates, responsibilities, and achievements.
                  </p>
                </Field>
                <Field label="Education" htmlFor="profile-education" className="sm:col-span-2">
                  <Textarea
                    id="profile-education"
                    rows={3}
                    maxLength={3000}
                    value={draft.education}
                    onChange={(event) => updateDraft({ education: event.target.value })}
                    placeholder="Qualification | Institution | Year"
                  />
                </Field>
                <Field
                  label="Certifications"
                  htmlFor="profile-certifications"
                  className="sm:col-span-2"
                >
                  <Textarea
                    id="profile-certifications"
                    rows={3}
                    maxLength={3000}
                    value={draft.certifications}
                    onChange={(event) => updateDraft({ certifications: event.target.value })}
                    placeholder="Certification | Issuing organization | Year"
                  />
                </Field>
              </div>

              <div className="flex flex-col gap-4 rounded-xl border border-border/70 bg-muted/30 p-4 sm:flex-row sm:items-center">
                <div className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-full border border-border bg-card text-xl font-semibold text-navy">
                  {draft.photo ? (
                    <img src={draft.photo} alt="" className="size-full object-cover" />
                  ) : (
                    initials
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-foreground">Profile photo</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    PNG, JPG or WebP · up to 5 MB · shown on your CV and saved in this browser
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => photoInput.current?.click()}
                  >
                    <Camera /> {draft.photo ? "Change" : "Upload"}
                  </Button>
                  {draft.photo && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => updateDraft({ photo: "" })}
                    >
                      <X /> Remove
                    </Button>
                  )}
                </div>
                <input
                  ref={photoInput}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  aria-label="Upload profile photo"
                  onChange={async (event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    if (!file) return;
                    try {
                      const photo = await imageFileToDataUrl(file, 600);
                      updateDraft({ photo });
                    } catch (error) {
                      toast.error(
                        error instanceof Error ? error.message : "That image could not be used.",
                      );
                    }
                  }}
                />
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setDraft(null);
                    setEditOpen(false);
                  }}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={save.isPending}>
                  <Save /> {save.isPending ? "Saving…" : "Save profile"}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
