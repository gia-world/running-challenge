"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

export type ActiveTab = "home" | "feed" | "certify" | "status";

const ITEMS = [
  { key: "home", href: "/home", label: "홈", icon: "🏠" },
  { key: "feed", href: "/feed", label: "피드", icon: "📷" },
  { key: "certify", href: "/certify", label: "인증", icon: "➕" },
  { key: "status", href: "/status", label: "현황판", icon: "📊" },
] as const satisfies { key: ActiveTab; href: string; label: string; icon: string }[];

/**
 * Always visible, on every page — always shows the same 4 daily-habit
 * screens (everything else, 관리자/마이페이지/시즌 전체 기록/로그아웃, lives
 * in the header's hamburger menu instead). `active` is omitted on pages
 * that aren't one of the 4 (마이페이지, 시즌 전체 기록, 관리자) — the nav
 * still renders, just with nothing highlighted, since none of the icons
 * actually represents where you are.
 */
/** Input types that bring up the on-screen keyboard (checkbox/radio/file/etc. don't). */
const NON_TEXT_INPUT_TYPES = new Set([
  "checkbox",
  "radio",
  "file",
  "button",
  "submit",
  "reset",
  "range",
  "color",
  "image",
  "hidden",
]);

function opensKeyboard(el: EventTarget | null): boolean {
  if (el instanceof HTMLTextAreaElement) return !el.readOnly;
  if (el instanceof HTMLInputElement) return !el.readOnly && !NON_TEXT_INPUT_TYPES.has(el.type);
  return el instanceof HTMLElement && el.isContentEditable;
}

/**
 * Hidden while a text field has focus. iOS resizes the viewport in its own
 * way when the keyboard comes up, and a `position: fixed; bottom: 0` nav
 * either floats up on top of the keyboard or jumps around while it slides
 * in and out — the nav isn't usable mid-typing anyway, so just get it out
 * of the way.
 */
function useKeyboardOpen() {
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    const handleFocusIn = (e: FocusEvent) => setIsOpen(opensKeyboard(e.target));
    // focusout fires before focus lands on the next field, so check where
    // focus actually ended up once it settles — otherwise tabbing from one
    // field to the next would flash the nav back for a frame.
    const handleFocusOut = () =>
      requestAnimationFrame(() => setIsOpen(opensKeyboard(document.activeElement)));

    document.addEventListener("focusin", handleFocusIn);
    document.addEventListener("focusout", handleFocusOut);
    return () => {
      document.removeEventListener("focusin", handleFocusIn);
      document.removeEventListener("focusout", handleFocusOut);
    };
  }, []);

  return isOpen;
}

export function BottomNav({ active }: { active?: ActiveTab }) {
  const isKeyboardOpen = useKeyboardOpen();
  if (isKeyboardOpen) return null;

  return (
    <nav className="fixed inset-x-0 bottom-0 flex border-t border-border bg-surface pb-[env(safe-area-inset-bottom)]">
      {ITEMS.map((item) => {
        const isActive = item.key === active;
        return (
          <Link
            key={item.key}
            href={item.href}
            className={
              isActive
                ? "flex flex-1 flex-col items-center gap-1 py-3 text-sm font-medium text-primary"
                : "flex flex-1 flex-col items-center gap-1 py-3 text-sm font-medium text-ink-tertiary"
            }
          >
            <span className="text-lg">{item.icon}</span>
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
