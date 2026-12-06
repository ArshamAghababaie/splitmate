"use client";

import {
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";

type DrawerProps = {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
};

const noopSubscribe = () => () => {};

export function Drawer({ open, onClose, title, children }: DrawerProps) {
  // `mounted` keeps the sheet in the DOM until its slide-out finishes;
  // `visible` drives the slide/fade classes.
  const [mounted, setMounted] = useState(open);
  const [visible, setVisible] = useState(false);
  // The portal needs document.body, so render nothing on the server.
  const isBrowser = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );

  // Adjust state while rendering (not in an effect) when `open` changes.
  if (open && !mounted) setMounted(true);
  if (!open && visible) setVisible(false);

  useEffect(() => {
    if (open) {
      document.body.style.overflow = "hidden";
      // Two frames so the off-screen position paints before sliding in.
      let raf2 = 0;
      const raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => setVisible(true));
      });
      return () => {
        cancelAnimationFrame(raf1);
        cancelAnimationFrame(raf2);
      };
    } else {
      document.body.style.overflow = "";
    }
  }, [open]);

  useEffect(() => {
    return () => {
      document.body.style.overflow = "";
    };
  }, []);

  const handleTransitionEnd = () => {
    if (!open) setMounted(false);
  };

  if (!isBrowser || (!mounted && !open)) return null;

  return createPortal(
    <>
      <div
        className={`fixed inset-0 z-40 bg-black/40 transition-opacity duration-300 ${visible ? "opacity-100" : "opacity-0"}`}
        onClick={onClose}
      />
      <div
        className={`fixed bottom-0 left-0 right-0 z-50 max-h-[90vh] overflow-y-auto rounded-t-2xl border-t-2 border-x-2 border-ink bg-surface transition-transform duration-300 ${visible ? "translate-y-0" : "translate-y-full"}`}
        onTransitionEnd={handleTransitionEnd}
      >
        <div className="flex justify-center">
          <div className="mt-3 mb-4 h-1.5 w-10 rounded-full bg-ink-muted" />
        </div>
        {title && (
          <h2 className="px-5 pb-3 font-display text-lg font-semibold text-ink">
            {title}
          </h2>
        )}
        <div className="px-5 pb-6">{children}</div>
      </div>
    </>,
    document.body,
  );
}
