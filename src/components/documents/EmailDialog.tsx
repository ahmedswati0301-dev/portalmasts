import { Download, Mail } from "lucide-react";
import { useEffect, useState } from "react";
import { z } from "zod";
import { Field } from "@/components/common/ui";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { DOC_LABELS, type CompanySettings, type DocumentRecord } from "@/types";

const schema = z.object({
  to: z.string().trim().email("Enter a valid email address.").max(255),
  subject: z.string().trim().min(1, "Enter a subject.").max(200),
  message: z.string().trim().max(1500, "Keep the message under 1,500 characters."),
});

interface Props {
  open: boolean;
  doc: DocumentRecord;
  settings: CompanySettings;
  busy: boolean;
  onDownload: () => void;
  onClose: () => void;
}

export function EmailDialog({ open, doc, settings, busy, onDownload, onClose }: Props) {
  const label = DOC_LABELS[doc.type];
  const [to, setTo] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setTo(doc.customer.email);
    setSubject(`${label} ${doc.number} — ${settings.name}`);
    setMessage(
      `Dear ${doc.customer.attention || doc.customer.name || "Sir / Madam"},\n\nPlease find attached ${label.toLowerCase()} ${doc.number}.\n\nKind regards,\n${settings.name}\n${settings.phone}`,
    );
    setError("");
    // Refill only when the dialog opens, so typing is not overwritten.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const send = () => {
    const parsed = schema.safeParse({ to, subject, message });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the form.");
      return;
    }
    const { data } = parsed;
    window.location.href = `mailto:${encodeURIComponent(data.to)}?subject=${encodeURIComponent(data.subject)}&body=${encodeURIComponent(data.message)}`;
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display uppercase text-navy">Send {label} by email</DialogTitle>
          <DialogDescription>
            Download the PDF, then open your email app with this message filled in and attach the PDF there.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <Field label="To" htmlFor="email-to">
            <Input id="email-to" type="email" value={to} maxLength={255} onChange={(e) => setTo(e.target.value)} />
          </Field>
          <Field label="Subject" htmlFor="email-subject">
            <Input id="email-subject" value={subject} maxLength={200} onChange={(e) => setSubject(e.target.value)} />
          </Field>
          <Field label="Message" htmlFor="email-message">
            <Textarea id="email-message" rows={7} value={message} maxLength={1500} onChange={(e) => setMessage(e.target.value)} />
          </Field>
          {error && (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          )}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onDownload} disabled={busy}>
            <Download /> Download PDF
          </Button>
          <Button type="button" onClick={send}>
            <Mail /> Open in email app
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
