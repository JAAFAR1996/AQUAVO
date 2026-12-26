import { Input } from "@/components/ui/input";
import { documentDir } from "@/i18n/document-locale";
import { Label } from "@/components/ui/label";
import { User, Phone, MapPin, AlertCircle, Search, ChevronDown } from "lucide-react";
import { CustomerInfo, GOVERNORATES } from "./types";
import { Link } from "wouter";
import { useState, useRef, useEffect } from "react";
import { cn } from "@/lib/utils";
import { useTranslation } from "react-i18next";
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "framer-motion";
import "./phone-code-slots.css";

export function normalizePhoneInputDigits(value: string): string {
    const arabicIndic = "٠١٢٣٤٥٦٧٨٩";
    const easternArabic = "۰۱۲۳۴۵۶۷۸۹";
    return value
        .replace(/[٠-٩]/g, (digit) => String(arabicIndic.indexOf(digit)))
        .replace(/[۰-۹]/g, (digit) => String(easternArabic.indexOf(digit)));
}


/**
 * Adapted from React Bits Micro / CodeSlots (spring fill + rising digit).
 * Phone checkout keeps the native, controlled tel field: the original
 * one-time-code input, success wash and error clearing are not appropriate.
 * Use imperative MotionValues because AQUAVO disables Framer Motion component
 * transitions globally; leave site-wide motion settings unchanged.
 * Original defaults: 0.2 bounce, 0.3s settle, 8px rise and 20ms cascade.
 */
function PhoneNumberSpringSlot({
    char,
    index,
    active,
    invalid,
    delayMs,
    reducedMotion,
    hint,
}: {
    char: string;
    /** Example digit, shown only while the whole number is empty. */
    hint?: string;
    index: number;
    active: boolean;
    invalid: boolean;
    delayMs: number;
    reducedMotion: boolean | null;
}) {
    const progress = useMotionValue(char ? 1 : 0);
    const previousChar = useRef(char);
    const lastCharacter = useRef(char);
    const latestDelayMs = useRef(delayMs);
    latestDelayMs.current = delayMs;
    if (char) lastCharacter.current = char;

    const fillScale = useTransform(progress, (t) => "scale(" + Math.max(0, t) + ")");
    const digitLift = useTransform(progress, (t) => "translateY(" + (1 - t) * 8 + "px)");
    const digitOpacity = useTransform(progress, (t) => Math.min(1, Math.max(0, t)));

    useEffect(() => {
        if (previousChar.current === char) return;
        previousChar.current = char;

        if (reducedMotion) {
            progress.jump(char ? 1 : 0);
            return;
        }

        if (char) {
            // From React Bits: expanding fill and lifting digit share one spring.
            progress.jump(0);
            const controls = animate(progress, 1, {
                type: "spring",
                duration: 0.3,
                bounce: 0.2,
                delay: latestDelayMs.current / 1000,
            });
            return () => controls.stop();
        }

        const controls = animate(progress, 0, {
            type: "spring",
            duration: 0.3,
            bounce: 0.2,
            delay: latestDelayMs.current / 1000,
        });
        return () => controls.stop();
    }, [char, progress, reducedMotion]);

    return (
        <span
            data-phone-slot={index}
            data-active={active ? "" : undefined}
            data-filled={char ? "" : undefined}
            className={cn(
                "relative flex h-11 min-w-0 flex-1 items-center justify-center overflow-hidden rounded-[6px] border tabular-nums",
                invalid
                    ? "border-red-500/70 bg-red-500/5"
                    : active
                        ? "border-primary bg-primary/10 ring-1 ring-primary/25"
                        : "border-border/80 bg-muted/30",
            )}
        >
            <motion.span
                data-testid="phone-slot-fill"
                aria-hidden="true"
                className="absolute inset-0 rounded-[inherit] bg-primary"
                style={{ transform: fillScale }}
            />
            {hint && !char && (
                <span aria-hidden="true" data-testid="phone-slot-hint" className="absolute inset-0 flex items-center justify-center text-[clamp(12px,2.7vw,17px)] leading-none text-muted-foreground/45">
                    {hint}
                </span>
            )}
            {lastCharacter.current && (
                <motion.span
                    data-testid="phone-slot-digit"
                    className="absolute inset-0 z-[1] flex items-center justify-center font-semibold text-primary-foreground text-[clamp(12px,2.7vw,17px)] leading-none"
                    style={{ transform: digitLift, opacity: digitOpacity }}
                >
                    {lastCharacter.current}
                </motion.span>
            )}
        </span>
    );
}

function PhoneNumberCodeSlots({
    value,
    focused,
    caretIndex,
    invalid,
}: {
    value: string;
    focused: boolean;
    caretIndex: number;
    invalid: boolean;
}) {
    const reducedMotion = useReducedMotion();
    const digits = value.replace(/\D/g, "");
    const isInternational = /^\s*\+?964/.test(value);
    const isLocalWithoutZero = /^\s*7/.test(value);
    const slotCount = Math.max(isInternational ? 13 : isLocalWithoutZero ? 10 : 11, digits.length);
    const activeSlot = Math.min(caretIndex, slotCount - 1);

    // The original React Bits caret travels with the active slot, rather than
    // blinking independently in the next box. Use fractional CSS positioning
    // so it stays aligned even when 11/13 slots shrink on a mobile screen.
    const caretPosition = useMotionValue(activeSlot);
    useEffect(() => {
        if (reducedMotion) {
            caretPosition.jump(activeSlot);
            return;
        }
        const controls = animate(caretPosition, activeSlot, {
            type: "spring",
            duration: 0.3,
            bounce: 0.2,
        });
        return () => controls.stop();
    }, [activeSlot, caretPosition, reducedMotion]);
    const caretLeft = useTransform(caretPosition, (index) => {
        const emptyGapWidth = (slotCount - 1) * 4;
        const fraction = (index + 0.5) / slotCount;
        const offset = 4 * index - emptyGapWidth * fraction;
        return "calc(" + (fraction * 100) + "% " + (offset < 0 ? "- " : "+ ") + Math.abs(offset) + "px)";
    });

    // Pasting/autofilling cascades at 20ms per digit; single keys are instant.
    const previousDigitsRef = useRef(digits);
    const previousDigits = previousDigitsRef.current;
    const firstChanged = Array.from({ length: Math.max(digits.length, previousDigits.length) }).findIndex(
        (_, i) => digits[i] !== previousDigits[i]
    );
    const bulkChange = Math.abs(digits.length - previousDigits.length) > 1;
    previousDigitsRef.current = digits;

    return (
        <div
            data-testid="phone-digit-slots"
            data-aquavo-phone-slots
            aria-hidden="true"
            data-clarity-mask="True"
            dir="ltr"
            className="pointer-events-none relative flex h-full w-full items-center gap-1"
        >
            {Array.from({ length: slotCount }, (_, index) => (
                <PhoneNumberSpringSlot
                    key={index}
                    char={digits[index] ?? ""}
                    hint={digits ? undefined : PHONE_EXAMPLE[index]}
                    index={index}
                    active={focused && index === activeSlot}
                    invalid={invalid}
                    reducedMotion={reducedMotion}
                    delayMs={bulkChange && firstChanged >= 0 && index >= firstChanged ? (index - firstChanged) * 20 : 0}
                />
            ))}
            {focused && !digits[activeSlot] && (
                <motion.span
                    data-testid="phone-slot-caret"
                    className="aqv-phone-code-caret absolute z-[3] h-5 w-[1.5px] -translate-x-1/2 bg-foreground"
                    style={{ left: caretLeft }}
                />
            )}
        </div>
    );
}

/** Desktop pointers can type straight away; phones and tablets see the list first. */
function opensWithKeyboard(): boolean {
    return typeof window === "undefined" || !window.matchMedia?.("(pointer: coarse)").matches;
}

/** Same example as the native placeholder and the error message. */
const PHONE_EXAMPLE = "07801234567";

interface CustomerInfoFormProps {
    customerInfo: CustomerInfo;
    setCustomerInfo: (info: CustomerInfo) => void;
    errors: Record<string, string>;
    isGuest: boolean;
}

export function CustomerInfoForm({ customerInfo, setCustomerInfo, errors, isGuest }: CustomerInfoFormProps) {
    const { t } = useTranslation("checkout");
    const govLabel = (value: string, fallback: string) => t(`governorates.${value}` as "governorates.baghdad", { defaultValue: fallback });
    const [govOpen, setGovOpen] = useState(false);
    const [govSearch, setGovSearch] = useState("");
    const [phoneFocused, setPhoneFocused] = useState(false);
    const [phoneCaretIndex, setPhoneCaretIndex] = useState(0);
    const phoneSlotRowRef = useRef<HTMLDivElement>(null);
    const [activeIndex, setActiveIndex] = useState(0);
    const dropdownRef = useRef<HTMLDivElement>(null);
    const triggerRef = useRef<HTMLButtonElement>(null);

    const filteredGovs = GOVERNORATES.filter(gov =>
        gov.label.includes(govSearch) || govLabel(gov.value, gov.label).toLowerCase().includes(govSearch.toLowerCase()) || gov.value.toLowerCase().includes(govSearch.toLowerCase())
    );

    const selectedGov = GOVERNORATES.find(g => g.value === customerInfo.governorate);
    const selectedLabel = selectedGov ? govLabel(selectedGov.value, selectedGov.label) : undefined;

    const syncPhoneCaret = (input: HTMLInputElement) => {
        const cursor = input.selectionStart ?? input.value.length;
        const digitIndex = input.value.slice(0, cursor).replace(/\D/g, "").length;
        setPhoneCaretIndex(digitIndex);
    };

    // A tap on a digit slot places the actual native input cursor at that digit.
    // Paste, delete, selection and browser autofill still operate on one input.
    const handlePhoneClick = (event: React.MouseEvent<HTMLInputElement>) => {
        const slots = Array.from(phoneSlotRowRef.current?.querySelectorAll<HTMLElement>("[data-phone-slot]") ?? []);
        if (!slots.length) return;

        const clickX = event.clientX;
        const requestedIndex = slots.findIndex((slot) => {
            const rect = slot.getBoundingClientRect();
            return clickX < rect.left + rect.width / 2;
        });
        const digitIndex = requestedIndex < 0 ? slots.length : requestedIndex;
        const value = event.currentTarget.value;
        let offset = 0;
        let matchedDigits = 0;
        while (offset < value.length && matchedDigits < digitIndex) {
            if (/\d/.test(value[offset])) matchedDigits++;
            offset++;
        }
        event.currentTarget.setSelectionRange(offset, offset);
        setPhoneCaretIndex(matchedDigits);
    };

    const selectGov = (value: string) => {
        setCustomerInfo({ ...customerInfo, governorate: value });
        setGovOpen(false);
        setGovSearch("");
        triggerRef.current?.focus();
    };

    const closeGov = () => {
        setGovOpen(false);
        setGovSearch("");
        triggerRef.current?.focus();
    };

    // Keyboard navigation for the searchable listbox
    const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === "ArrowDown") {
            e.preventDefault();
            setActiveIndex(i => Math.min(i + 1, filteredGovs.length - 1));
        } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActiveIndex(i => Math.max(i - 1, 0));
        } else if (e.key === "Enter") {
            e.preventDefault();
            const gov = filteredGovs[activeIndex];
            if (gov) selectGov(gov.value);
        } else if (e.key === "Escape") {
            e.preventDefault();
            closeGov();
        }
    };

    // Reset the highlighted option whenever the list or open-state changes
    useEffect(() => { setActiveIndex(0); }, [govSearch, govOpen]);

    // Close on outside click
    useEffect(() => {
        if (!govOpen) return;
        const handler = (e: MouseEvent) => {
            if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
                setGovOpen(false);
                setGovSearch("");
            }
        };
        document.addEventListener("mousedown", handler);
        return () => document.removeEventListener("mousedown", handler);
    }, [govOpen]);

    return (
        <div className="space-y-4 mt-4">
            {/* Guest Checkout Note - Only show if not logged in */}
            {isGuest && (
                <div className="rounded-lg border border-primary/20 bg-primary/5 px-4 py-3 text-sm">
                    <p>
                        <Link href="/login" data-track="checkout_login">
                            <span className="text-primary font-semibold hover:underline cursor-pointer">{t("form.login")}</span>
                        </Link>
                        {t("form.guestNote")}
                    </p>
                </div>
            )}

            <div className="space-y-2">
                <Label htmlFor="name" className="flex items-center gap-2">
                    <User className="h-4 w-4" />
                    {t("form.name")}
                </Label>
                <Input
                    id="name"
                    data-clarity-mask="True"
                    placeholder={t("form.namePlaceholder")}
                    autoComplete="name"
                    value={customerInfo.name}
                    onChange={(e) => setCustomerInfo({ ...customerInfo, name: e.target.value })}
                    className={errors.name ? 'border-red-500' : ''}
                    aria-invalid={!!errors.name}
                    aria-required="true"
                    aria-describedby={errors.name ? "name-error" : undefined}
                />
                {errors.name && (
                    <p id="name-error" role="alert" className="text-sm text-red-500 flex items-center gap-1">
                        <AlertCircle className="h-3 w-3" />
                        {errors.name}
                    </p>
                )}
            </div>

            <div className="space-y-2">
                <Label htmlFor="phone" className="flex items-center gap-2">
                    <Phone className="h-4 w-4" />
                    {t("form.phone")}
                </Label>
                <div ref={phoneSlotRowRef} className="relative h-11 w-full" dir="ltr">
                    <PhoneNumberCodeSlots
                        value={customerInfo.phone}
                        focused={phoneFocused}
                        caretIndex={phoneCaretIndex}
                        invalid={!!errors.phone}
                    />
                    {/* Single native input: visually hidden over the slots, but fully operable. */}
                    <input
                        id="phone"
                        type="tel"
                        inputMode="tel"
                        data-clarity-mask="True"
                        placeholder="07801234567"
                        autoComplete="tel"
                        value={customerInfo.phone}
                        onChange={(e) => {
                            setCustomerInfo({ ...customerInfo, phone: normalizePhoneInputDigits(e.target.value) });
                            syncPhoneCaret(e.currentTarget);
                        }}
                        onFocus={(e) => {
                            setPhoneFocused(true);
                            syncPhoneCaret(e.currentTarget);
                        }}
                        onBlur={() => setPhoneFocused(false)}
                        onSelect={(e) => syncPhoneCaret(e.currentTarget)}
                        onClick={handlePhoneClick}
                        className="absolute inset-0 z-10 h-full w-full cursor-text rounded-sm border-0 bg-transparent p-0 text-base text-transparent opacity-0 outline-none"
                        dir="ltr"
                        aria-invalid={!!errors.phone}
                        aria-required="true"
                        aria-describedby={errors.phone ? "phone-help phone-error" : "phone-help"}
                    />
                </div>
                <p id="phone-help" className="text-xs leading-5 text-muted-foreground">
                    {t("form.phoneHelp")}
                </p>
                {errors.phone && (
                    <p id="phone-error" role="alert" className="text-sm text-red-500 flex items-center gap-1">
                        <AlertCircle className="h-3 w-3" />
                        {errors.phone}
                    </p>
                )}
            </div>

            {/* Governorate — Custom inline searchable dropdown (works inside Radix Dialog) */}
            <div className="space-y-2">
                <Label htmlFor="governorate" className="flex items-center gap-2">
                    <MapPin className="h-4 w-4" />
                    {t("form.governorate")}
                </Label>
                <div className="relative" ref={dropdownRef}>
                    {/* Trigger button */}
                    <button
                        type="button"
                        id="governorate"
                        ref={triggerRef}
                        role="combobox"
                        aria-expanded={govOpen}
                        aria-haspopup="listbox"
                        aria-controls="governorate-listbox"
                        aria-invalid={!!errors.governorate}
                        aria-required="true"
                        aria-describedby={errors.governorate ? "governorate-error" : undefined}
                        onClick={() => { setGovOpen(prev => !prev); setGovSearch(""); }}
                        onKeyDown={(e) => {
                            if ((e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") && !govOpen) {
                                e.preventDefault();
                                setGovOpen(true);
                                setGovSearch("");
                            }
                        }}
                        className={cn(
                            "w-full min-h-11 flex items-center justify-between px-4 py-2 rounded-md border text-base text-start",
                            "bg-background hover:bg-accent/30 transition-colors cursor-pointer",
                            errors.governorate ? "border-red-500" : "border-input",
                            !customerInfo.governorate && "text-muted-foreground"
                        )}
                    >
                        <span>{selectedLabel || t("form.governoratePlaceholder")}</span>
                        <ChevronDown className={cn("h-4 w-4 opacity-50 transition-transform duration-200", govOpen && "rotate-180")} />
                    </button>

                    {/* Inline dropdown — no Portal, stays inside Dialog DOM */}
                    {govOpen && (
                        <div className="absolute z-[9999] w-full mt-1 rounded-md border border-border bg-popover shadow-lg overflow-hidden">
                            {/* Search input */}
                            <div className="flex items-center border-b border-border px-2">
                                <Search className="h-4 w-4 text-muted-foreground shrink-0" />
                                {/* 16px minimum: iPhone Safari zooms the page into smaller fields and never zooms back.
                                    On touch screens the list opens without the keyboard so it does not cover the options. */}
                                <input
                                    autoFocus={opensWithKeyboard()}
                                    data-clarity-mask="True"
                                    role="combobox"
                                    aria-expanded={govOpen}
                                    aria-controls="governorate-listbox"
                                    aria-autocomplete="list"
                                    aria-activedescendant={filteredGovs[activeIndex] ? `gov-opt-${filteredGovs[activeIndex].value}` : undefined}
                                    aria-label={t("form.governorateSearch")}
                                    placeholder={t("form.governorateSearchPlaceholder")}
                                    value={govSearch}
                                    onChange={(e) => setGovSearch(e.target.value)}
                                    onKeyDown={handleSearchKeyDown}
                                    className="min-w-0 flex-1 px-2 py-3 text-base bg-transparent outline-none text-start"
                                    dir={documentDir()}
                                />
                            </div>
                            {/* Options list */}
                            <ul id="governorate-listbox" role="listbox" aria-label={t("form.governorate")} className="max-h-[min(20rem,50vh)] overflow-y-auto overscroll-contain py-1 !px-0">
                                {filteredGovs.length === 0 ? (
                                    <li className="px-3 py-2 text-sm text-muted-foreground text-center">{t("form.noResults")}</li>
                                ) : filteredGovs.map((gov, idx) => (
                                    <li
                                        key={gov.value}
                                        id={`gov-opt-${gov.value}`}
                                        role="option"
                                        aria-selected={customerInfo.governorate === gov.value}
                                        onMouseDown={(e) => e.preventDefault()}
                                        onClick={() => selectGov(gov.value)}
                                        onMouseEnter={() => setActiveIndex(idx)}
                                        className={cn(
                                            "flex min-h-11 items-center px-4 text-base cursor-pointer text-start hover:bg-accent hover:text-accent-foreground transition-colors",
                                            idx === activeIndex && "bg-accent text-accent-foreground",
                                            customerInfo.governorate === gov.value && "bg-primary/10 text-primary font-medium"
                                        )}
                                    >
                                        {govLabel(gov.value, gov.label)}
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}
                </div>
                {errors.governorate && (
                    <p id="governorate-error" role="alert" className="text-sm text-red-500 flex items-center gap-1">
                        <AlertCircle className="h-3 w-3" />
                        {errors.governorate}
                    </p>
                )}
            </div>

            <div className="space-y-2">
                <Label htmlFor="address" className="flex items-center gap-2">
                    <MapPin className="h-4 w-4" />
                    {t("form.address")}
                </Label>
                <Input
                    id="address"
                    data-clarity-mask="True"
                    placeholder={t("form.addressPlaceholder")}
                    autoComplete="street-address"
                    value={customerInfo.address}
                    onChange={(e) => setCustomerInfo({ ...customerInfo, address: e.target.value })}
                    className={errors.address ? 'border-red-500' : ''}
                    aria-invalid={!!errors.address}
                    aria-required="true"
                    aria-describedby={errors.address ? "address-error" : undefined}
                />
                {errors.address && (
                    <p id="address-error" role="alert" className="text-sm text-red-500 flex items-center gap-1">
                        <AlertCircle className="h-3 w-3" />
                        {errors.address}
                    </p>
                )}
            </div>

            <div className="space-y-2">
                <Label htmlFor="notes">{t("form.notes")}</Label>
                <Input
                    id="notes"
                    data-clarity-mask="True"
                    placeholder={t("form.notesPlaceholder")}
                    autoComplete="off"
                    value={customerInfo.notes}
                    onChange={(e) => setCustomerInfo({ ...customerInfo, notes: e.target.value })}
                />
            </div>
        </div>
    );
}
