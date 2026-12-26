"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

// Cart kept in the browser; checkout turns it into an order (app/(shop)/checkout).

export type CartLine = {
  key: string; // product slug + flavour + size
  slug: string;
  name: string;
  info: string;
  kind: string;
  category?: string; // food, litter, toys or pharmacy (older saved carts lack it)
  tone: string;
  imageUrl?: string | null;
  price: number;
  qty: number;
};

type CartContextValue = {
  lines: CartLine[];
  count: number;
  total: number;
  bumps: number;
  add: (line: Omit<CartLine, "qty">, qty?: number) => void;
  setQty: (key: string, qty: number) => void;
  clear: () => void;
};

const CartContext = createContext<CartContextValue | null>(null);
// v2: prices are US cents (v1 carts held rupees and are dropped).
const STORAGE_KEY = "billi-cart-v2";

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [bumps, setBumps] = useState(0);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      // Reading saved browser state once on mount.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (saved) setLines(JSON.parse(saved));
    } catch {
      // Ignore a corrupt or unavailable store.
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (loaded) localStorage.setItem(STORAGE_KEY, JSON.stringify(lines));
  }, [lines, loaded]);

  const add = useCallback<CartContextValue["add"]>((line, qty = 1) => {
    setLines((current) => {
      const found = current.find((l) => l.key === line.key);
      if (found) return current.map((l) => (l.key === line.key ? { ...l, qty: l.qty + qty } : l));
      return [...current, { ...line, qty }];
    });
    setBumps((n) => n + 1);
  }, []);

  const setQty = useCallback((key: string, qty: number) => {
    setLines((current) =>
      qty <= 0 ? current.filter((l) => l.key !== key) : current.map((l) => (l.key === key ? { ...l, qty } : l)),
    );
    setBumps((n) => n + 1);
  }, []);

  const clear = useCallback(() => setLines([]), []);

  const value = useMemo(
    () => ({
      lines,
      count: lines.reduce((a, l) => a + l.qty, 0),
      total: lines.reduce((a, l) => a + l.qty * l.price, 0),
      bumps,
      add,
      setQty,
      clear,
    }),
    [lines, bumps, add, setQty, clear],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used inside CartProvider");
  return ctx;
}
