"use client";

import { useEffect } from "react";
import type { DriverLocale } from "./driver-i18n";
import { translatePhrase } from "./driver-phrases";

// Some screens are shared with the office and still render German labels (statuses, the vehicle file, tracking).
// For drivers using Polish, Ukrainian or Russian this translates those known phrases on screen.
// User content (inputs, chat messages) is never touched.
const ATTRIBUTES = ["placeholder", "title", "aria-label"];
const SKIP = "input, textarea, [contenteditable], script, style, .trip-chat-message, .chat-bubble, .direct-message, code, pre";

export function DriverTranslator({ locale }: { locale: DriverLocale }) {
  useEffect(() => {
    const root = document.body;
    const originals = new WeakMap<Node, string>();
    const attributeOriginals = new WeakMap<Element, Map<string, string>>();

    const textNode = (node: Text) => {
      const parent = node.parentElement;
      if (!parent || parent.closest(SKIP)) return;
      const current = node.nodeValue || "";
      const known = originals.get(node);
      // React wrote a new text since our last change: that is the new original.
      const original = known !== undefined && current === translatePhrase(locale, known) ? known : current;
      originals.set(node, original);
      const next = translatePhrase(locale, original);
      if (next !== current) node.nodeValue = next;
    };
    const element = (el: Element) => {
      if (el.closest("script, style")) return;
      let saved = attributeOriginals.get(el);
      for (const name of ATTRIBUTES) {
        const current = el.getAttribute(name);
        if (current === null) continue;
        if (!saved) { saved = new Map(); attributeOriginals.set(el, saved); }
        const known = saved.get(name);
        const original = known !== undefined && current === translatePhrase(locale, known) ? known : current;
        saved.set(name, original);
        const next = translatePhrase(locale, original);
        if (next !== current) el.setAttribute(name, next);
      }
    };
    const walk = (node: Node) => {
      if (node.nodeType === Node.TEXT_NODE) return textNode(node as Text);
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      element(node as Element);
      const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
      while (walker.nextNode()) {
        const current = walker.currentNode;
        if (current.nodeType === Node.TEXT_NODE) textNode(current as Text); else element(current as Element);
      }
    };

    walk(root);
    const observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        if (mutation.type === "characterData") textNode(mutation.target as Text);
        else if (mutation.type === "attributes") element(mutation.target as Element);
        else mutation.addedNodes.forEach(walk);
      }
    });
    observer.observe(root, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRIBUTES });
    return () => {
      observer.disconnect();
      // Put the German originals back, so a later language (or German) starts from a clean screen.
      const restore = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
      while (restore.nextNode()) {
        const node = restore.currentNode;
        if (node.nodeType === Node.TEXT_NODE) { const original = originals.get(node); if (original !== undefined && node.nodeValue !== original) node.nodeValue = original; }
        else { const saved = attributeOriginals.get(node as Element); saved?.forEach((value, name) => (node as Element).setAttribute(name, value)); }
      }
    };
  }, [locale]);
  return null;
}
