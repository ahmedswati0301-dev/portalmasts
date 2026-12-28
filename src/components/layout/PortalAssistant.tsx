import {
  ArrowUpRight,
  Bot,
  ChevronLeft,
  GripVertical,
  LoaderCircle,
  Send,
  Sparkles,
} from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/hooks/auth-context";
import {
  getAssistantUnavailableReply,
  getPortalAssistantAnswer,
  portalAssistantReplySchema,
  resolvePortalAssistantCommand,
  type PortalAssistantReply,
} from "@/services/portal-assistant";
import { toast } from "sonner";
import { useDraggableControl } from "@/hooks/use-draggable-control";

type ChatMessage =
  | { role: "assistant"; content: string; actions: PortalAssistantReply["actions"] }
  | { role: "user"; content: string };

const SUGGESTED_QUESTIONS = [
  "Open GRN & Invoices",
  "How do I create and download an invoice?",
  "Which information is saved in the cloud?",
  "How do I find my previous documents?",
];

export function PortalAssistant() {
  const { session } = useAuth();
  const controlDrag = useDraggableControl(session?.user.id ?? "", "assistant");
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [capsuleVisible, setCapsuleVisible] = useState(false);
  const conversationEndRef = useRef<HTMLDivElement>(null);
  const collapseTimerRef = useRef<number | null>(null);

  const clearCollapseTimer = () => {
    if (collapseTimerRef.current !== null) {
      window.clearTimeout(collapseTimerRef.current);
      collapseTimerRef.current = null;
    }
  };

  const scheduleCollapse = () => {
    clearCollapseTimer();
    collapseTimerRef.current = window.setTimeout(() => {
      setOpen(false);
      setCapsuleVisible(false);
      collapseTimerRef.current = null;
    }, 2000);
  };

  useEffect(() => () => clearCollapseTimer(), []);

  useEffect(() => {
    conversationEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, sending, error, open]);

  const sendMessage = async (text: string) => {
    const content = text.trim();
    if (!content || sending) return;
    if (!session?.access_token) {
      setError("Your session has expired. Sign in again to continue.");
      return;
    }

    const userMessage: ChatMessage = { role: "user", content };
    const command = resolvePortalAssistantCommand(content);
    if (command) {
      setMessages([
        ...messages,
        userMessage,
        { role: "assistant", content: `Opening ${command.label}.`, actions: [] },
      ]);
      setInput("");
      setError(null);
      setOpen(false);
      toast.success(`Opening ${command.label}`);
      try {
        await navigate({ to: command.to });
      } catch {
        toast.error(`Could not open ${command.label}. Please try again.`);
        setOpen(true);
      }
      return;
    }

    const nextMessages = [...messages, userMessage];
    const knownAnswer = getPortalAssistantAnswer(content);
    if (knownAnswer) {
      setMessages([
        ...nextMessages,
        { role: "assistant", content: knownAnswer.answer, actions: knownAnswer.actions },
      ]);
      setInput("");
      setError(null);
      return;
    }

    setMessages(nextMessages);
    setInput("");
    setError(null);
    setSending(true);

    try {
      const response = await fetch("/api/assistant/chat", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messages: nextMessages.slice(-8).map(({ role, content }) => ({ role, content })),
        }),
      });
      let payload: unknown;
      try {
        payload = await response.json();
      } catch {
        throw new Error("Portal Assistant couldn't respond just now. Please try again.");
      }
      if (!response.ok) {
        if (response.status === 503) {
          const fallback = getAssistantUnavailableReply();
          setMessages([
            ...nextMessages,
            { role: "assistant", content: fallback.answer, actions: fallback.actions },
          ]);
          return;
        }
        const errorMessage =
          payload && typeof payload === "object" && "error" in payload ? payload.error : undefined;
        throw new Error(
          typeof errorMessage === "string" ? errorMessage : "The assistant could not respond.",
        );
      }
      const reply = portalAssistantReplySchema.safeParse(payload);
      if (!reply.success) {
        throw new Error("Portal Assistant couldn't prepare an answer just now. Please try again.");
      }
      setMessages([
        ...nextMessages,
        { role: "assistant", content: reply.data.answer, actions: reply.data.actions },
      ]);
    } catch (reason) {
      setMessages(messages);
      setInput(content);
      setError(
        reason instanceof TypeError
          ? "We couldn't connect to Portal Assistant. Check your internet connection and try again."
          : reason instanceof Error
            ? reason.message
            : "Portal Assistant couldn't respond just now. Please try again.",
      );
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void sendMessage(input);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen);
        if (!nextOpen) setCapsuleVisible(false);
      }}
    >
      {capsuleVisible ? (
        <DialogTrigger asChild>
          <Button
            type="button"
            {...controlDrag.handlers}
            style={controlDrag.style}
            data-floating-control="assistant"
            title="Drag vertically to reposition"
            onMouseEnter={clearCollapseTimer}
            onMouseLeave={() => {
              if (!open) setCapsuleVisible(false);
            }}
            className="fixed bottom-12 right-0 z-30 h-11 touch-none cursor-grab rounded-l-full rounded-r-none border border-r-0 px-3 shadow-lg active:cursor-grabbing"
            aria-label="Open Portal Assistant"
          >
            <Sparkles className="size-4" />
            <span className="text-xs">Ask Assistant</span>
            <GripVertical className="size-3 text-white/60" aria-hidden="true" />
          </Button>
        </DialogTrigger>
      ) : (
        <button
          type="button"
          {...controlDrag.handlers}
          style={controlDrag.style}
          onClick={() => setCapsuleVisible(true)}
          onMouseEnter={() => setCapsuleVisible(true)}
          data-floating-control="assistant"
          title="Show Ask Assistant"
          className="fixed bottom-12 right-0 z-30 grid size-11 touch-none place-items-center rounded-l-xl border border-r-0 border-white/20 bg-primary text-primary-foreground shadow-lg"
          aria-label="Show Ask Assistant"
        >
          <ChevronLeft className="size-5" aria-hidden="true" />
        </button>
      )}
      <DialogContent
        onMouseEnter={clearCollapseTimer}
        onMouseLeave={scheduleCollapse}
        className="flex max-h-[85dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg"
      >
        <DialogHeader className="border-b px-5 py-4 pr-12 text-left">
          <div className="flex items-center gap-3">
            <div className="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary">
              <Bot className="size-5" />
            </div>
            <div>
              <DialogTitle>MAS TECH Support Desk</DialogTitle>
              <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                <span className="size-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                Portal Assistant · Instant guidance
              </p>
            </div>
          </div>
          <DialogDescription>
            Ask about any feature, or type “Open GRN &amp; Invoices” to jump straight to a page.
          </DialogDescription>
        </DialogHeader>
        <div
          className="min-h-48 flex-1 space-y-3 overflow-y-auto p-4"
          role="log"
          aria-label="Assistant conversation"
          aria-live="polite"
        >
          {messages.length === 0 ? (
            <div className="space-y-4">
              <p className="rounded-2xl rounded-tl-sm bg-muted px-4 py-3 text-sm leading-6">
                Hi! I can guide you through Document Studio, explain its features, and help with
                common workflows. What would you like to know?
              </p>
              <div className="flex flex-col items-start gap-2">
                {SUGGESTED_QUESTIONS.map((question) => (
                  <button
                    key={question}
                    type="button"
                    disabled={sending}
                    onClick={() => void sendMessage(question)}
                    className="rounded-full border px-3 py-2 text-left text-xs text-foreground transition-colors hover:bg-accent disabled:opacity-50"
                  >
                    {question}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((message, index) => (
              <div
                key={`${index}-${message.role}`}
                className={`max-w-[92%] ${
                  message.role === "user"
                    ? "ml-auto rounded-2xl rounded-tr-sm bg-primary px-4 py-3 text-primary-foreground"
                    : ""
                }`}
              >
                <p
                  className={`whitespace-pre-wrap text-sm leading-6 ${
                    message.role === "assistant"
                      ? "rounded-2xl rounded-tl-sm bg-muted px-4 py-3"
                      : ""
                  }`}
                >
                  {message.content}
                </p>
                {message.role === "assistant" && message.actions.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {message.actions.map((action) => (
                      <Button
                        key={`${action.to}-${action.label}`}
                        variant="outline"
                        size="sm"
                        className="rounded-lg"
                        asChild
                      >
                        <Link to={action.to} onClick={() => setOpen(false)}>
                          {action.label}
                          <ArrowUpRight />
                        </Link>
                      </Button>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}
          {sending && (
            <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
              <LoaderCircle className="size-4 animate-spin" />
              Thinking…
            </p>
          )}
          {error && (
            <p
              className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive"
              role="alert"
            >
              {error}
            </p>
          )}
          <div ref={conversationEndRef} />
        </div>
        <form onSubmit={handleSubmit} className="flex items-end gap-2 border-t p-3">
          <Textarea
            value={input}
            onChange={(event) => {
              setInput(event.target.value);
              if (error) setError(null);
            }}
            onKeyDown={handleKeyDown}
            placeholder="Ask about using the portal…"
            aria-label="Your message"
            maxLength={2000}
            rows={2}
            className="max-h-32 min-h-11 resize-none"
            disabled={sending}
          />
          <Button
            type="submit"
            size="icon"
            className="size-11 shrink-0"
            aria-label="Send message"
            disabled={sending || !input.trim()}
          >
            <Send />
          </Button>
        </form>
        <p className="px-4 pb-3 text-center text-[11px] text-muted-foreground">
          AI can make mistakes. Don’t share passwords or sensitive customer information.
        </p>
      </DialogContent>
    </Dialog>
  );
}
