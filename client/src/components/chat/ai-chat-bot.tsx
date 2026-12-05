import { useState, useRef, useEffect, useMemo, memo, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { motion, AnimatePresence } from "framer-motion";
import { useLocation } from "wouter";
import { useAuth } from "@/contexts/auth-context";
import { useCart } from "@/contexts/cart-context";
import { useToast } from "@/hooks/use-toast";
import {
    MessageCircle,
    Send,
    X,
    Bot,
    User,
    Loader2,
    Minimize2,
    Fish,
    Star,
    ShoppingCart,
    ThumbsUp,
    ThumbsDown,
    Headphones,
    ChevronRight,
} from "lucide-react";

import { cn } from "@/lib/utils";
import { addCsrfHeader } from "@/lib/csrf";
import { fetchProduct } from "@/lib/api";
import { formatPrice } from "@/lib/format";
import { openWhatsApp } from "@/lib/whatsapp";
import { useTranslation } from "react-i18next";
import { i18next } from "@/i18n";
import { parseLocale } from "@shared/i18n/locales";
import { shrimpLimitMessage, shrimpRetryAfter, type ShrimpLimitCode } from "@shared/shrimp-rate-limit";
import { shrimpCareSources, trustedShrimpCareSources, type ShrimpCareSource } from "@shared/shrimp-care-sources";

interface Product {
    id: string;
    slug?: string;
    name: string;
    price: string | number;
    priceDisplay?: string;
    image: string;
    category: string;
    rating: number | null;
}

interface ChatMessage {
    role: "user" | "assistant";
    content: string;
    timestamp: Date;
    products?: Product[];
    sources?: ShrimpCareSource[];
    feedback?: "up" | "down" | null;
    feedbackPending?: boolean;
    failed?: boolean;
}

// ============================================================
// Lightweight Markdown Renderer (no external deps)
// Handles: **bold**, • bullets, ⚠️ warnings, line breaks
// ============================================================
const ChatMarkdown = memo(function ChatMarkdown({ text }: { text: string }) {
    const rendered = useMemo(() => {
        const lines = text.split("\n");
        return lines.map((line, i) => {
            const trimmed = line.trim();
            if (!trimmed) return <br key={i} />;

            // Warning line styling
            const isWarning = trimmed.startsWith("⚠️") || trimmed.startsWith("تحذير") || trimmed.startsWith("خطر");

            // Numbered list detection (1. 2. 3. etc.)
            const numberedMatch = trimmed.match(/^(\d+)\.\s+(.+)$/);
            const isNumbered = !!numberedMatch;

            // Bullet point detection
            const isBullet = !isNumbered && (trimmed.startsWith("•") || trimmed.startsWith("- ") || trimmed.startsWith("* "));
            const bulletContent = isBullet ? trimmed.replace(/^[•\-*]\s*/, "") : trimmed;

            // Bold-only header detection (line is entirely **text**)
            const isHeader = !isNumbered && !isBullet && /^\*\*[^*]+\*\*[:\s]*$/.test(trimmed);

            // Process inline **bold** markers
            const rawContent = isNumbered ? numberedMatch![2] : (isBullet ? bulletContent : trimmed);
            const parts = rawContent.split(/(\*\*[^*]+\*\*)/g);
            const processed = parts.map((part, j) => {
                if (part.startsWith("**") && part.endsWith("**")) {
                    return <strong key={j} className="font-bold">{part.slice(2, -2)}</strong>;
                }
                return <span key={j}>{part}</span>;
            });

            if (isWarning) {
                return (
                    <div key={i} className="bg-red-500/15 border border-red-500/30 rounded-lg px-2.5 py-1.5 my-1 text-red-200">
                        {processed}
                    </div>
                );
            }

            if (isHeader) {
                return (
                    <p key={i} className="font-bold text-foreground mt-2 mb-0.5">{processed}</p>
                );
            }

            if (isNumbered) {
                return (
                    <div key={i} className="flex gap-2 items-start my-0.5">
                        <span className="text-primary font-bold flex-shrink-0 min-w-[1.2rem] text-right">{numberedMatch![1]}.</span>
                        <span>{processed}</span>
                    </div>
                );
            }

            if (isBullet) {
                return (
                    <div key={i} className="flex gap-1.5 items-start pr-1 my-0.5">
                        <span className="text-primary mt-0.5 flex-shrink-0">•</span>
                        <span>{processed}</span>
                    </div>
                );
            }

            return <p key={i} className="my-0.5">{processed}</p>;
        });
    }, [text]);

    return <div className="space-y-0.5">{rendered}</div>;
});

// ============================================================
// Compact Product Card with Add-to-Cart (2026 Conversational Commerce)
// ============================================================
const ChatProductCard = memo(function ChatProductCard({
    product,
    onView,
    onAddToCart,
}: {
    product: Product;
    onView: () => void;
    onAddToCart: () => Promise<void>;
}) {
    const { t } = useTranslation("tools");
    const [adding, setAdding] = useState(false);
    const price = product.priceDisplay || (Number(product.price) > 0 ? formatPrice(product.price) : t("ai-chat-bot.s1"));
    return (
        <div className="flex items-center gap-2 p-1.5 rounded-lg bg-background/50 border border-border/50 hover:border-primary/40 hover:bg-background/80 transition-all group">
            <img
                src={product.image}
                alt={product.name}
                className="w-10 h-10 object-cover rounded-md flex-shrink-0 cursor-pointer"
                loading="lazy"
                onClick={onView}
            />
            <div className="flex-1 min-w-0 cursor-pointer" onClick={onView}>
                <h4 className="text-[11px] font-medium line-clamp-1 group-hover:text-primary transition-colors">
                    {product.name}
                </h4>
                <div className="flex items-center gap-1.5">
                    {Number(product.rating) > 0 && (
                        <span className="text-[10px] text-amber-400 flex items-center gap-0.5">
                            <Star className="w-2.5 h-2.5 fill-amber-400" />
                            {product.rating}
                        </span>
                    )}
                    <span className="text-[11px] font-bold text-primary">{price}</span>
                </div>
            </div>
            {/* 🛒 Add to Cart — 2026 Conversational Commerce */}
            <Button
                size="icon"
                variant="ghost"
                className="h-7 w-7 flex-shrink-0 hover:bg-primary/20 hover:text-primary"
                disabled={adding}
                onClick={async () => {
                    setAdding(true);
                    try { await onAddToCart(); } finally { setAdding(false); }
                }}
                aria-label={t("ai-chat-bot.s2", { v0: product.name })}
            >
                <ShoppingCart className="w-3.5 h-3.5" />
            </Button>
        </div>
    );
});

// ============================================================
// 👍/👎 Feedback Buttons (2026 Data-Driven Improvement)
// ============================================================
const FeedbackButtons = memo(function FeedbackButtons({
    feedback,
    pending,
    onFeedback,
}: {
    feedback?: "up" | "down" | null;
    pending?: boolean;
    onFeedback: (type: "up" | "down") => void;
}) {
  const { t } = useTranslation("tools");
    if (feedback) {
        return (
            <div className="flex items-center gap-1 mt-1">
                <span className="text-[10px] text-muted-foreground/60">
                    {feedback === "up" ? t("ai-chat-bot.s3") : t("ai-chat-bot.s4")}
                </span>
            </div>
        );
    }

    return (
        <div className="flex items-center gap-0.5 mt-1 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
            <Button
                size="icon"
                variant="ghost"
                className="h-5 w-5 hover:bg-green-500/20 hover:text-green-400"
                disabled={pending}
                onClick={() => onFeedback("up")}
                aria-label={t("ai-chat-bot.s5")}
            >
                <ThumbsUp className="w-3 h-3" />
            </Button>
            <Button
                size="icon"
                variant="ghost"
                className="h-5 w-5 hover:bg-red-500/20 hover:text-red-400"
                disabled={pending}
                onClick={() => onFeedback("down")}
                aria-label={t("ai-chat-bot.s6")}
            >
                <ThumbsDown className="w-3 h-3" />
            </Button>
        </div>
    );
});

// ============================================================
// Streaming API Call — كلمة بكلمة مثل Claude
// ============================================================
type ChatCooldown = { code: ShrimpLimitCode; seconds: number };

async function streamChatMessage(
    message: string,
    history: ChatMessage[],
    signal: AbortSignal,
    onChunk: (text: string) => void,
    onDone: (products: Product[], normalizedText: string | undefined, sources: ShrimpCareSource[]) => void,
    onError: (msg: string, cooldown?: ChatCooldown) => void,
    onCartAction?: (productId: string, productName: string) => void
): Promise<void> {
    const response = await fetch("/api/ai/chat/stream", {
        method: "POST",
        headers: addCsrfHeader({ "Content-Type": "application/json" }),
        signal,
        credentials: "include",
        body: JSON.stringify({
            message,
            history: history.map(m => ({ role: m.role, content: m.content })),
        }),
    });

    const reportLimit = (code: ShrimpLimitCode, seconds: number | undefined) =>
        onError(shrimpLimitMessage(code, parseLocale(i18next.language) ?? "ar", seconds),
            seconds ? { code, seconds } : undefined);
    if (!response.ok || !response.body) {
        if (response.status === 429 || response.status === 503) {
            const error = await response.json().catch(() => null);
            const code = error?.code === "provider_rate_limited" ? "provider_rate_limited"
                : response.status === 429 ? "chat_rate_limited" : undefined;
            if (code) {
                reportLimit(code, shrimpRetryAfter(response.headers.get("Retry-After")) ?? shrimpRetryAfter(error?.retryAfterSeconds));
                return;
            }
        }
        onError(i18next.t("tools:ai-chat-bot.s7"));
        return;
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (!signal.aborted) {
        const { done, value } = await reader.read();
        if (signal.aborted) return;
        buffer += decoder.decode(value, { stream: !done });
        const lines = buffer.split("\n");
        buffer = done ? "" : lines.pop() ?? "";

        for (const line of lines) {
            if (!line.startsWith("data: ")) continue;
            const data = line.slice(6).trim();
            if (data === "[DONE]") break;
            let event;
            try { event = JSON.parse(data); } catch { continue; }
            if (event?.type === "chunk" && typeof event.text === "string") {
                onChunk(event.text);
            } else if (event?.type === "cart_action") {
                onCartAction?.(event.productId, event.productName);
            } else if (event?.type === "done") {
                onDone(event.products || [], event.normalizedText, trustedShrimpCareSources(event.sources));
                return;
            } else if (event?.type === "error") {
                if (event.code === "provider_rate_limited") reportLimit(event.code, shrimpRetryAfter(event.retryAfterSeconds));
                else onError(i18next.t("tools:ai-chat-bot.s8"));
                return;
            }
        }
        if (done) break;
    }
    if (!signal.aborted) onError(i18next.t("tools:ai-chat-bot.s7"));
}

// ============================================================
// Proactive Chat Triggers (2026 Predictive Automation)
// ============================================================
function useProactiveChat(isOpen: boolean) {
    const [hasTriggered, setHasTriggered] = useState(false);
    const [showProactiveHint, setShowProactiveHint] = useState(false);

    useEffect(() => {
        if (isOpen || hasTriggered) return;

        // Trigger after 45 seconds of browsing
        const timer = setTimeout(() => {
            setShowProactiveHint(true);
            setHasTriggered(true);

            // Auto-hide after 8 seconds
            setTimeout(() => setShowProactiveHint(false), 8000);
        }, 45000);

        return () => clearTimeout(timer);
    }, [isOpen, hasTriggered]);

    // Product page detection
    useEffect(() => {
        if (isOpen || hasTriggered) return;

        const path = window.location.pathname;
        if (path.includes("/products/") && !path.endsWith("/products")) {
            // User is viewing a specific product — wait 15 sec then hint
            const timer = setTimeout(() => {
                setShowProactiveHint(true);
                setHasTriggered(true);
                setTimeout(() => setShowProactiveHint(false), 8000);
            }, 15000);

            return () => clearTimeout(timer);
        }
    }, [isOpen, hasTriggered]);

    return { showProactiveHint, setShowProactiveHint };
}

// ============================================================
// Main Chat Component — 2026 Edition
// ============================================================
interface ChatEntryProps {
    openRequest?: number;
    mobileLauncher?: boolean;
}

export function AIChatBot(props: ChatEntryProps) {
    const { user } = useAuth();
    return <ChatSession key={user?.id ?? "guest"} {...props} />;
}

function ChatSession({ openRequest = 0, mobileLauncher = true }: ChatEntryProps) {
    const { t } = useTranslation("tools");
    const { addItem, refetchCart } = useCart();
    const { toast } = useToast();
    const [, setLocation] = useLocation();

    const [isOpen, setIsOpen] = useState(false);
    const [isMinimized, setIsMinimized] = useState(false);
    const [messages, setMessages] = useState<ChatMessage[]>([]);
    const [input, setInput] = useState("");
    const [isStreaming, setIsStreaming] = useState(false);
    const [cooldowns, setCooldowns] = useState<{ until: number; question?: string }[]>([]);
    useEffect(() => {
        if (!cooldowns.length) return;
        const earliest = Math.min(...cooldowns.map(entry => entry.until));
        const timer = window.setTimeout(() => {
            setCooldowns(current => current.filter(entry => entry.until > Date.now()));
        }, Math.max(0, earliest - Date.now()));
        return () => window.clearTimeout(timer);
    }, [cooldowns]);
    const isCoolingDown = (question: string) => cooldowns.some(entry =>
        entry.until > Date.now() && (entry.question === undefined || entry.question === question.trim()));
    const scrollRef = useRef<HTMLDivElement>(null);
    const activeStream = useRef<AbortController | null>(null);
    const session = useRef<AbortController | null>(null);
    const pendingFeedback = useRef(new Set<number>());
    const { showProactiveHint, setShowProactiveHint } = useProactiveChat(isOpen);

    useEffect(() => {
        if (openRequest) {
            setIsMinimized(false);
            setIsOpen(true);
        }
    }, [openRequest]);

    useEffect(() => {
        session.current = new AbortController();
        return () => {
            session.current?.abort();
            activeStream.current?.abort();
        };
    }, []);

    useEffect(() => {
        const viewport = scrollRef.current?.querySelector("[data-radix-scroll-area-viewport]");
        if (viewport) viewport.scrollTop = viewport.scrollHeight;
    }, [messages, isOpen, isMinimized]);

    const handleSend = async (value: string) => {
        const question = value.trim();
        if (!question || activeStream.current || isCoolingDown(question)) return;

        const controller = new AbortController();
        activeStream.current = controller;
        setInput("");
        setIsStreaming(true);
        const answerIndex = messages.length + 1;
        setMessages(prev => [
            ...prev,
            { role: "user", content: question, timestamp: new Date() },
            { role: "assistant", content: "", timestamp: new Date() },
        ]);
        const updateAnswer = (changes: Partial<ChatMessage>) => {
            if (!controller.signal.aborted) {
                setMessages(prev => prev.map((msg, i) => i === answerIndex ? { ...msg, ...changes } : msg));
            }
        };
        const fail = (content: string, cooldown?: ChatCooldown) => {
            if (controller.signal.aborted) return;
            updateAnswer({ content, failed: true });
            setInput(question);
            if (cooldown) {
                // Only the per-client site limit blocks every question. A provider
                // cooldown still permits a different question served by the store.
                const scopedQuestion = cooldown.code === "provider_rate_limited" ? question : undefined;
                const until = Date.now() + cooldown.seconds * 1000;
                setCooldowns(current => [...current.filter(entry => entry.question !== scopedQuestion),
                    { question: scopedQuestion, until }]);
            }
        };
        // Remember what the customer told us even if the assistant could not
        // respond. A retry already carries its question in the next user turn.
        const history = messages.filter((msg, i) => {
            if (msg.role === "assistant") return !msg.failed && !!msg.content;
            if (!messages[i + 1]?.failed) return true;
            return msg.content !== (messages[i + 2]?.content ?? question);
        }).slice(-20);
        let answer = "";
        try {
            await streamChatMessage(question, history, controller.signal,
                chunk => {
                    answer += chunk;
                    updateAnswer({ content: answer });
                },
                (products, normalizedText, sources) => {
                    const content = normalizedText || answer;
                    if (!content.trim()) return fail(t("ai-chat-bot.s8"));
                    updateAnswer({ content, products, sources });
                },
                fail,
                (_productId, productName) => {
                    void refetchCart();
                    toast({
                        title: t("ai-chat-bot.s11"),
                        description: t("ai-chat-bot.s12", { v0: productName }),
                        swipeCart: true, cartAction: true,
                    });
                }
            );
        } catch {
            fail(t("ai-chat-bot.s7"));
        } finally {
            activeStream.current = null;
            if (!controller.signal.aborted) setIsStreaming(false);
        }
    };

    const handleFeedback = async (index: number, type: "up" | "down") => {
        const answer = messages[index];
        const signal = session.current?.signal;
        if (!signal || !answer?.content || answer.failed || answer.feedback || pendingFeedback.current.has(index)) return;
        pendingFeedback.current.add(index);
        const updateFeedback = (changes: Partial<ChatMessage>) => {
            if (!signal.aborted) setMessages(prev => prev.map((msg, i) => i === index ? { ...msg, ...changes } : msg));
        };
        updateFeedback({ feedbackPending: true });
        try {
            const res = await fetch("/api/ai/feedback", {
                method: "POST",
                headers: addCsrfHeader({ "Content-Type": "application/json" }),
                credentials: "include",
                signal,
                body: JSON.stringify({ type, messageIndex: index, userMessage: messages[index - 1].content, aiResponse: answer.content }),
            });
            if (!res.ok) throw new Error("Feedback request failed");
            updateFeedback({ feedback: type });
        } catch {
            if (!signal.aborted) toast({ title: t("ai-chat-bot.feedbackFailed"), variant: "destructive" });
        } finally {
            pendingFeedback.current.delete(index);
            updateFeedback({ feedbackPending: false });
        }
    };

    const handleAddToCart = async (product: Product) => {
        const signal = session.current?.signal;
        try {
            // Chat cards carry a summary. Guest cart stock checks and variant
            // selection need the current full product from the storefront.
            const current = await fetchProduct(product.id);
            if (!signal || signal.aborted) return;
            if (current.hasVariants) {
                setLocation(`/products/${current.slug || current.id}`);
                setIsOpen(false);
            } else {
                await addItem(current);
            }
        } catch {
            if (!signal?.aborted) toast({ title: t("ai-chat-bot.productFailed"), variant: "destructive" });
        }
    };

    // Handle contact support
    const handleContactSupport = useCallback(() => {
        // Open WhatsApp or Instagram
        openWhatsApp({ source: "chatbot", message: t("ai-chat-bot.s13") });
    }, [t]);

    // Quick questions
    const quickQuestions = [
        t("ai-chat-bot.s14"),
        t("ai-chat-bot.s15"),
        t("ai-chat-bot.s16"),
    ];

    return (
        <>
            {/* Proactive Chat Hint — 2026 Predictive Automation */}
            <AnimatePresence>
                {showProactiveHint && !isOpen && (
                    <motion.div
                        initial={{ opacity: 0, y: 10, x: -10 }}
                        animate={{ opacity: 1, y: 0, x: 0 }}
                        exit={{ opacity: 0, y: 10 }}
                        className="fixed bottom-[88px] left-6 z-50 hidden md:block"
                    >
                        <div
                            className="bg-card border border-primary/30 rounded-2xl rounded-bl-none shadow-xl px-4 py-3 max-w-[260px] cursor-pointer hover:border-primary/60 transition-all"
                            onClick={() => {
                                setShowProactiveHint(false);
                                setIsOpen(true);
                            }}
                        >
                            <p className="text-xs text-foreground leading-relaxed">
                                {t("ai-chat-bot.s17")}
                            </p>
                            <div className="flex items-center gap-1 mt-1.5 text-primary">
                                <span className="text-[10px] font-medium">{t("ai-chat-bot.s18")}</span>
                                <ChevronRight className="w-3 h-3" />
                            </div>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Floating Button */}
            <AnimatePresence>
                {!isOpen && (
                    <motion.div
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        exit={{ scale: 0 }}
                        className={cn("fixed bottom-6 left-6 z-50", !mobileLauncher && "hidden md:block")}
                    >
                        <Button
                            onClick={() => { setIsOpen(true); setShowProactiveHint(false); }}
                            className="w-14 h-14 rounded-full shadow-2xl bg-gradient-to-br from-primary via-cyan-500 to-blue-600 hover:from-primary/90 hover:to-blue-700 p-0"
                            aria-label={t("ai-chat-bot.s19")}
                        >
                            <div className="relative">
                                <MessageCircle className="w-6 h-6" aria-hidden="true" />
                                <span className="absolute -top-1 -right-1 w-3 h-3 bg-green-400 rounded-full animate-pulse" />
                            </div>
                        </Button>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Chat Window */}
            <AnimatePresence>
                {isOpen && (
                    <motion.div
                        initial={{ opacity: 0, y: 20, scale: 0.95 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 20, scale: 0.95 }}
                        transition={{ type: "spring", stiffness: 300, damping: 25 }}
                        className={cn(
                            "fixed z-[60]",
                            "inset-0 sm:inset-auto",
                            "sm:bottom-6 sm:left-6 sm:w-[420px] sm:max-w-[calc(100vw-32px)]"
                        )}
                    >
                        <Card className={cn(
                            "shadow-2xl border-primary/20 overflow-hidden h-full sm:h-auto sm:rounded-xl rounded-none flex flex-col",
                            isMinimized && "h-auto"
                        )}>
                            {/* Header */}
                            <CardHeader className="p-3 bg-gradient-to-r from-primary via-cyan-500 to-blue-600 text-white flex-shrink-0">
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2">
                                        <div className="p-1.5 bg-card/20 rounded-lg">
                                            <Fish className="w-5 h-5" />
                                        </div>
                                        <div>
                                            <CardTitle className="text-sm font-bold">{t("ai-chat-bot.s20")}</CardTitle>
                                            <div className="flex items-center gap-1">
                                                <span className="text-xs opacity-80">{t("ai-chat-bot.s21")}</span>
                                            </div>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-1">
                                        {/* 📞 Contact Support — 2026 Hybrid Handoff */}
                                        <Button
                                            variant="ghost"
                                            size="icon"
                                            className="h-7 w-7 text-white hover:bg-white/20"
                                            onClick={handleContactSupport}
                                            aria-label={t("ai-chat-bot.s22")}
                                            title={t("ai-chat-bot.s23")}
                                        >
                                            <Headphones className="w-4 h-4" aria-hidden="true" />
                                        </Button>
                                        <Button
                                            variant="ghost"
                                            size="icon"
                                            className="h-7 w-7 text-white hover:bg-white/20"
                                            onClick={() => setIsMinimized(!isMinimized)}
                                            aria-label={t("ai-chat-bot.s24")}
                                        >
                                            <Minimize2 className="w-4 h-4" aria-hidden="true" />
                                        </Button>
                                        <Button
                                            variant="ghost"
                                            size="icon"
                                            className="h-7 w-7 text-white hover:bg-white/20"
                                            onClick={() => setIsOpen(false)}
                                            aria-label={t("ai-chat-bot.s25")}
                                        >
                                            <X className="w-4 h-4" aria-hidden="true" />
                                        </Button>
                                    </div>
                                </div>
                            </CardHeader>

                            {/* Content */}
                            {!isMinimized && (
                                <CardContent className="p-0 flex flex-col flex-1 overflow-hidden">
                                    {/* Messages */}
                                    <ScrollArea className="flex-1 sm:h-[420px] p-3" ref={scrollRef}>
                                        <div className="space-y-3">
                                            <div className="flex gap-2 items-start">
                                                <Bot className="w-5 h-5 mt-1 text-primary" aria-hidden="true" />
                                                <p className="bg-muted rounded-2xl px-3 py-2 text-xs leading-relaxed">{t("ai-chat-bot.s10")}</p>
                                            </div>
                                            {messages.map((message, messageIndex) => (
                                                message.content &&
                                                <div
                                                    key={`${message.timestamp.getTime()}-${message.role}`}
                                                    className={cn(
                                                        "flex gap-2 group",
                                                        message.role === "user" ? "flex-row-reverse" : ""
                                                    )}
                                                >
                                                    {/* Avatar */}
                                                    <div
                                                        className={cn(
                                                            "w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5",
                                                            message.role === "user"
                                                                ? "bg-primary text-white"
                                                                : "bg-gradient-to-br from-cyan-500 to-blue-500 text-white"
                                                        )}
                                                    >
                                                        {message.role === "user" ? (
                                                            <User className="w-3 h-3" />
                                                        ) : (
                                                            <Bot className="w-3 h-3" />
                                                        )}
                                                    </div>

                                                    {/* Message Content */}
                                                    <div className="flex-1 max-w-[88%]">
                                                        <div
                                                            className={cn(
                                                                "rounded-2xl px-3 py-2 text-xs leading-relaxed",
                                                                message.role === "user"
                                                                    ? "bg-primary text-white rounded-tr-none ml-auto"
                                                                    : "bg-muted rounded-tl-none"
                                                            )}
                                                        >
                                                            {message.role === "assistant" ? (
                                                                <ChatMarkdown text={message.content} />
                                                            ) : (
                                                                <p className="whitespace-pre-wrap">{message.content}</p>
                                                            )}
                                                        </div>

                                                        {message.role === "assistant" && message.sources && message.sources.length > 0 && (
                                                            <details className="mt-2 text-xs">
                                                                <summary className="cursor-pointer py-1.5 text-muted-foreground">{t("ai-chat-bot.careSources.heading")}</summary>
                                                                <ul className="mt-1 space-y-1">
                                                                    {message.sources.map(source => (
                                                                        <li key={source}>
                                                                            <a href={shrimpCareSources[source]} target="_blank" rel="noopener noreferrer" className="block py-1 text-primary underline underline-offset-2">
                                                                                {t(`ai-chat-bot.careSources.${source}`)}
                                                                            </a>
                                                                        </li>
                                                                    ))}
                                                                </ul>
                                                            </details>
                                                        )}
                                                        {message.role === "assistant" && message.products && message.products.length > 0 && (
                                                            <div className="mt-1.5 space-y-1">
                                                                {message.products
                                                                    .slice(0, 3)
                                                                    .map((product) => (
                                                                        <ChatProductCard
                                                                            key={product.id}
                                                                            product={product}
                                                                            onView={() => {
                                                                                const productPath = product.slug || product.id;
                                                                                setLocation(`/products/${productPath}`);
                                                                                setIsOpen(false);
                                                                            }}
                                                                            onAddToCart={() => handleAddToCart(product)}
                                                                        />
                                                                    ))}
                                                            </div>
                                                        )}

                                                        {/* 👍/👎 Feedback — 2026 Data-Driven Improvement */}
                                                        {message.role === "assistant" && !message.failed && !(isStreaming && messageIndex === messages.length - 1) && (
                                                            <FeedbackButtons
                                                                pending={message.feedbackPending}
                                                                feedback={message.feedback}
                                                                onFeedback={(type) => handleFeedback(messageIndex, type)}
                                                            />
                                                        )}
                                                    </div>
                                                </div>
                                            ))}

                                            {/* Typing Indicator — only show when waiting for first chunk */}
                                            {isStreaming && messages[messages.length - 1]?.role === "assistant" && messages[messages.length - 1]?.content === "" && (
                                                <div className="flex gap-2">
                                                    <div className="w-6 h-6 rounded-full bg-gradient-to-br from-cyan-500 to-blue-500 flex items-center justify-center">
                                                        <Bot className="w-3 h-3 text-white" />
                                                    </div>
                                                    <div className="bg-muted rounded-2xl rounded-tl-none px-3 py-2">
                                                        <div className="flex items-center gap-1.5">
                                                            <div className="flex gap-1">
                                                                <span className="w-1.5 h-1.5 bg-muted-foreground/50 rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
                                                                <span className="w-1.5 h-1.5 bg-muted-foreground/50 rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
                                                                <span className="w-1.5 h-1.5 bg-muted-foreground/50 rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
                                                            </div>
                                                            <span className="text-[10px] text-muted-foreground">{t("ai-chat-bot.s26")}</span>
                                                        </div>
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    </ScrollArea>

                                    {/* Quick Questions */}
                                    {messages.length === 0 && (
                                        <div className="p-3 border-t bg-muted/30 flex-shrink-0">
                                            <p className="text-[10px] text-muted-foreground mb-2">{t("ai-chat-bot.s27")}</p>
                                            <div className="flex flex-wrap gap-1.5">
                                                {quickQuestions.map((q) => (
                                                    <Button
                                                        key={q}
                                                        variant="outline"
                                                        size="sm"
                                                        className="text-[10px] h-6 px-2"
                                                        onClick={() => void handleSend(q)}
                                                    >
                                                        {q}
                                                    </Button>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    {/* Contact Support Banner — 2026 Hybrid Handoff */}
                                    {messages.length >= 4 && (
                                        <div className="px-3 py-1.5 border-t bg-muted/20 flex-shrink-0">
                                            <button
                                                onClick={handleContactSupport}
                                                className="w-full flex items-center justify-center gap-1.5 text-[10px] text-muted-foreground hover:text-primary transition-colors"
                                            >
                                                <Headphones className="w-3 h-3" />
                                                {t("ai-chat-bot.s28")}
                                                <ChevronRight className="w-3 h-3" />
                                            </button>
                                        </div>
                                    )}

                                    {/* Input */}
                                    <div className="p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t flex-shrink-0">
                                        <div className="flex gap-2">
                                            <Input
                                                value={input}
                                                onChange={(e) => setInput(e.target.value)}
                                                onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && void handleSend(input)}
                                                placeholder={t("ai-chat-bot.s29")}
                                                disabled={isStreaming}
                                                className="flex-1 h-9 text-xs"
                                            />
                                            <Button
                                                onClick={() => void handleSend(input)}
                                                disabled={!input.trim() || isStreaming || isCoolingDown(input)}
                                                size="icon"
                                                className="h-9 w-9"
                                                aria-label={t("ai-chat-bot.s30")}
                                            >
                                                {isStreaming ? (
                                                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                                                ) : (
                                                    <Send className="w-4 h-4" aria-hidden="true" />
                                                )}
                                            </Button>
                                        </div>
                                    </div>
                                </CardContent>
                            )}
                        </Card>
                    </motion.div>
                )}
            </AnimatePresence>
        </>
    );
}
