"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { bankPost, passwordDigest, type BankAccount, type BankUser } from "@/lib/bank-api";

type BankSessionValue = {
  user: BankUser | null;
  account: BankAccount | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
  refreshAccount: () => Promise<BankAccount | null>;
  setUser: (user: BankUser) => void;
};

const BankSessionContext = createContext<BankSessionValue | null>(null);
const STORAGE_KEY = "bank3-user";

export function BankSessionProvider({ children }: { children: ReactNode }) {
  const [user, setUserState] = useState<BankUser | null>(null);
  const [account, setAccount] = useState<BankAccount | null>(null);
  const [loading, setLoading] = useState(true);

  const loadAccount = useCallback(async (accountId: number) => {
    const response = await bankPost<BankAccount[]>("account", { action: "getAccountNumber", account_id: accountId });
    const nextAccount = response.data?.[0] ?? null;
    setAccount(nextAccount);
    return nextAccount;
  }, []);

  useEffect(() => {
    let active = true;
    const restore = async () => {
      try {
        const saved = sessionStorage.getItem(STORAGE_KEY);
        if (saved) {
          const restored = JSON.parse(saved) as BankUser;
          if (restored.account_id && active) {
            setUserState(restored);
            await loadAccount(restored.account_id);
          }
        }
      } catch {
        sessionStorage.removeItem(STORAGE_KEY);
        if (active) setAccount(null);
      } finally {
        if (active) setLoading(false);
      }
    };
    void restore();
    return () => { active = false; };
  }, [loadAccount]);

  const setUser = useCallback((nextUser: BankUser) => {
    setUserState(nextUser);
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(nextUser));
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const passwordhash = await passwordDigest(password);
    const response = await bankPost<BankUser[]>("login", { action: "login", email: email.trim().toLowerCase(), passwordhash });
    const nextUser = response.data?.[0];
    if (!nextUser?.account_id) throw new Error("Нэвтрэх хариунд хэрэглэгчийн дугаар ирсэнгүй.");
    setUser(nextUser);
    await loadAccount(nextUser.account_id);
  }, [loadAccount, setUser]);

  const logout = useCallback(() => {
    sessionStorage.removeItem(STORAGE_KEY);
    setUserState(null);
    setAccount(null);
  }, []);

  const value = useMemo(() => ({ user, account, loading, login, logout, refreshAccount: () => user ? loadAccount(user.account_id) : Promise.resolve(null), setUser }), [user, account, loading, login, logout, loadAccount, setUser]);
  return <BankSessionContext.Provider value={value}>{children}</BankSessionContext.Provider>;
}

export function useBankSession() {
  const value = useContext(BankSessionContext);
  if (!value) throw new Error("useBankSession must be used inside BankSessionProvider");
  return value;
}
