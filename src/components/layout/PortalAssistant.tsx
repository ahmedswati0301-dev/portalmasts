import { Bot, LoaderCircle, Send, Sparkles } from "lucide-react";
import { useState, type FormEvent, type KeyboardEvent } from "react";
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

type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

const SUGGESTED_QUESTIONS = [
  "How do I create and download an invoice?",
  "Which information is saved in the cloud?",
  "How do I find my previous documents?",
];

export function PortalAssistant() {
  const { session } = useAuth();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const sendMessage = async (text: string) => {
    const content = text.trim();
    if (!content || sending) return;
    if (!session?.access_token) {
      setError("Your session has expired. Sign in again to continue.");
      return;
    }

    const userMessage: ChatMessage = { role: "user", content };
    const nextMessages = [...messages, userMessage];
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
        body: JSON.stringify({ messages: nextMessages.slice(-10) }),
      });
      const payload = (await response.json()) as { answer?: unknown; error?: unknown };
      if (!response.ok) {
        throw new Error(
          typeof payload.error === "string" ? payload.error : "The assistant could not respond.",
        );
      }
      if (typeof payload.answer !== "string" || !payload.answer.trim()) {
        throw new Error("The assistant returned an invalid reply. Please try again.");
      }
      setMessages([...nextMessages, { role: "assistant", content: payload.answer.trim() }]);
    } catch (reason) {
      setMessages(messages);
      setInput(content);
      setError(reason instanceof Error ? reason.message : "The assistant could not respond.");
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
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          type="button"
          className="fixed bottom-5 right-5 z-40 h-12 rounded-full px-5 shadow-lg"
          aria-label="Open Portal Assistant"
        >
          <Sparkles />
          <span>Ask Assistant</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="flex max-h-[85dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg">
        <DialogHeader className="border-b px-5 py-4 pr-12 text-left">
          <DialogTitle className="flex items-center gap-2">
            <Bot className="size-5 text-primary" />
            Portal Assistant
          </DialogTitle>
          <DialogDescription>
            Ask about portal features and workflows. Replies are informational and cannot access
            your records.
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
                className={`max-w-[90%] whitespace-pre-wrap rounded-2xl px-4 py-3 text-sm leading-6 ${
                  message.role === "user"
                    ? "ml-auto rounded-tr-sm bg-primary text-primary-foreground"
                    : "rounded-tl-sm bg-muted"
                }`}
              >
                {message.content}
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
            <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">
              {error}
            </p>
          )}
        </div>
        <form onSubmit={handleSubmit} className="flex items-end gap-2 border-t p-3">
          <Textarea
            value={input}
            onChange={(event) => setInput(event.target.value)}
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
