import { createFileRoute } from "@tanstack/react-router";
import { Download, Eye, Save, SlidersHorizontal, Upload, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Field, PageTitle, SectionCard } from "@/components/common/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useSaveSettings, useSettings } from "@/hooks/use-data";
import { DOCUMENT_NUMBER_PREFIXES } from "@/services/document-numbering";
import { imageFileToDataUrl } from "@/services/images";
import { DOC_LABELS, DOC_TYPES, type BankDetails, type CompanySettings } from "@/types";

export const Route = createFileRoute("/settings")({
  head: () => ({
    meta: [
      { title: "Company Settings — Document Studio" },
      { name: "description", content: "Set the company details, logo, bank details, VAT rate and numbering used on every document." },
      { property: "og:title", content: "Company Settings — Document Studio" },
      { property: "og:description", content: "Set the company details, logo, VAT rate and numbering used on every document." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SettingsPage,
});

function ImageField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="space-y-1.5">
      <p className="text-[13px] font-semibold text-muted-foreground">{label}</p>
      <div className="flex h-24 items-center justify-center rounded-xl border border-dashed border-input bg-card p-2">
        {value ? <img src={value} alt={label} className="max-h-full max-w-full object-contain" /> : <span className="text-xs text-muted-foreground">None</span>}
      </div>
      <div className="flex gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => input.current?.click()}>
          <Upload /> Upload
        </Button>
        {value && (
          <Button type="button" variant="ghost" size="sm" onClick={() => onChange("")}>
            <X /> Remove
          </Button>
        )}
      </div>
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        aria-label={`Upload ${label.toLowerCase()}`}
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          try {
            onChange(await imageFileToDataUrl(file));
          } catch (error) {
            toast.error(error instanceof Error ? error.message : "That image could not be used.");
          }
        }}
      />
    </div>
  );
}

function CompanyDocument({
  title,
  fileName,
  url,
}: {
  title: string;
  fileName: string;
  url: string;
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-border/80 bg-background">
      <div className="p-4">
        <p className="font-semibold">{title}</p>
        <p className="mt-1 text-xs text-muted-foreground">{fileName}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => window.open(url, "_blank", "noopener,noreferrer")}>
            <Eye /> View PDF
          </Button>
          <Button type="button" size="sm" asChild>
            <a href={url} download={fileName}>
              <Download /> Download PDF
            </a>
          </Button>
        </div>
      </div>
      <iframe
        src={`${url}#toolbar=0&navpanes=0`}
        title={title}
        className="h-64 w-full border-t border-border/80 bg-muted"
      />
    </div>
  );
}

function SettingsPage() {
  const settings = useSettings();
  const save = useSaveSettings();
  const [form, setForm] = useState<CompanySettings | null>(null);

  useEffect(() => {
    if (settings.data && !form) {
      setForm({ ...settings.data, prefixes: DOCUMENT_NUMBER_PREFIXES });
    }
  }, [settings.data, form]);

  if (!form) {
    return (
      <div className="space-y-5">
        <PageTitle icon={SlidersHorizontal}>Company Settings</PageTitle>
        <p className="text-sm text-muted-foreground">Loading…</p>
      </div>
    );
  }

  const set = (patch: Partial<CompanySettings>) => setForm({ ...form, ...patch });
  const setBank = (patch: Partial<BankDetails>) => set({ bank: { ...form.bank, ...patch } });
  const text = (key: "name" | "nameArabic" | "phone" | "email" | "trn" | "supplierNo" | "website" | "signatoryName" | "currency", label: string, extra?: { dir?: "rtl"; type?: string; max?: number }) => (
    <Field label={label} htmlFor={`set-${key}`}>
      <Input id={`set-${key}`} dir={extra?.dir ?? "ltr"} type={extra?.type ?? "text"} value={form[key]} maxLength={extra?.max ?? 200} onChange={(e) => set({ [key]: e.target.value })} />
    </Field>
  );
  const bank = (key: keyof BankDetails, label: string) => (
    <Field label={label} htmlFor={`bank-${key}`}>
      <Input id={`bank-${key}`} value={form.bank[key]} maxLength={120} onChange={(e) => setBank({ [key]: e.target.value })} />
    </Field>
  );

  const submit = () => {
    if (!form.name.trim()) {
      toast.error("Enter the company name.");
      return;
    }
    save.mutate(
      {
        ...form,
        prefixes: DOCUMENT_NUMBER_PREFIXES,
        vatPercent: Math.min(100, Math.max(0, form.vatPercent || 0)),
        currency: form.currency.trim().toUpperCase() || "AED",
      },
      {
        onSuccess: (saved) => {
          setForm(saved);
          toast.success("Company settings saved. New documents will use them.");
        },
        onError: (error) => toast.error(error.message),
      },
    );
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageTitle
        icon={SlidersHorizontal}
        actions={
          <Button type="button" onClick={submit} disabled={save.isPending}>
            <Save /> Save settings
          </Button>
        }
      >
        Company Settings
      </PageTitle>
      <p className="text-sm text-muted-foreground">
        Company details and defaults used on new documents.
      </p>

      <SectionCard
        title="Company"
        className="overflow-hidden rounded-xl border-border/80 bg-card shadow-sm"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          {text("name", "Company name (English)")}
          {text("nameArabic", "Company name (Arabic)", { dir: "rtl" })}
          <Field label="Address (printed after “P.O. Box :”)" htmlFor="set-address" className="sm:col-span-2">
            <Textarea id="set-address" rows={2} value={form.address} maxLength={500} onChange={(e) => set({ address: e.target.value })} />
          </Field>
          {text("phone", "Phone")}
          {text("email", "Email", { type: "email", max: 255 })}
          {text("trn", "TRN", { max: 40 })}
          {text("supplierNo", "Supplier number", { max: 40 })}
          {text("website", "Website")}
          {text("signatoryName", "Name printed under the signature")}
        </div>
      </SectionCard>

      <SectionCard
        title="Logo, signature and stamp"
        className="overflow-hidden rounded-xl border-border/80 bg-card shadow-sm"
      >
        <div className="grid gap-5 sm:grid-cols-3">
          <ImageField label="Company logo" value={form.logo} onChange={(logo) => set({ logo })} />
          <ImageField label="Signature" value={form.signature} onChange={(signature) => set({ signature })} />
          <ImageField label="Stamp" value={form.stamp} onChange={(stamp) => set({ stamp })} />
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          When a logo is set it replaces the company names at the top of each document, so use a logo that includes them.
        </p>
      </SectionCard>

      <SectionCard
        title="Company documents"
        className="overflow-hidden rounded-xl border-border/80 bg-card shadow-sm"
      >
        <div className="grid gap-4 lg:grid-cols-2">
          <CompanyDocument
            title="MAS Trade License 2027"
            fileName="MAS-TRADE-LICENSE-2027.pdf"
            url="/company-documents/MAS-TRADE-LICENSE-2027.pdf"
          />
          <CompanyDocument
            title="VAT Registration Certificate"
            fileName="VAT-REGISTRATION-CERTIFICATE.pdf"
            url="/company-documents/VAT-REGISTRATION-CERTIFICATE.pdf"
          />
        </div>
      </SectionCard>

      <SectionCard
        title="Defaults and numbering"
        className="overflow-hidden rounded-xl border-border/80 bg-card shadow-sm"
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Default VAT %" htmlFor="set-vat">
            <Input id="set-vat" type="number" min={0} max={100} step="any" value={form.vatPercent} onChange={(e) => set({ vatPercent: Number(e.target.value) || 0 })} />
          </Field>
          {text("currency", "Default currency", { max: 8 })}
          {DOC_TYPES.map((type) => (
            <Field key={type} label={`${DOC_LABELS[type]} prefix`} htmlFor={`prefix-${type}`}>
              <Input
                id={`prefix-${type}`}
                value={DOCUMENT_NUMBER_PREFIXES[type]}
                readOnly
                aria-readonly="true"
              />
            </Field>
          ))}
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          The structure is fixed: company, document type, two-digit year, and a continuous
          five-digit serial.
        </p>
      </SectionCard>

      <SectionCard
        title="Bank details (printed on tax invoices)"
        className="overflow-hidden rounded-xl border-border/80 bg-card shadow-sm"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          {bank("bankName", "Bank name")}
          {bank("accountType", "Account type")}
          {bank("accountName", "Account name")}
          {bank("currencySwift", "Account currency / Swift code")}
          {bank("accountNumber", "Account number")}
          {bank("iban", "IBAN")}
        </div>
      </SectionCard>
    </div>
  );
}
