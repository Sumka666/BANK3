"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import {
  Activity, ArrowDownUp, ArrowLeft, ArrowRight, Bell,
  CalendarClock, Check, ChevronDown, ChevronRight, CircleHelp, Copy,
  CreditCard, Eye, EyeOff, FileClock, FileText, Globe2, Headphones, House,
  Landmark, LogOut, Menu, MessageCircle, MoreHorizontal, Plus, QrCode, ReceiptText,
  Search, Send, ShieldCheck, Smartphone, Sparkles, Wallet, WalletCards, X,
} from "lucide-react";
import { BankApiError, bankPost, type BankAccount, type BankTransaction } from "@/lib/bank-api";
import { useBankSession } from "@/components/bank-session";

export function BankMark({ small = false }: { small?: boolean }) {
  return <span className={`bank-mark${small ? " bank-mark-small" : ""}`} aria-hidden="true"><span>B3</span></span>;
}

function Header({ active, onNotice }: { active: "home" | "transaction"; onNotice: (message: string) => void }) {
  const { user, logout } = useBankSession();
  const [time, setTime] = useState("--:--");
  useEffect(() => {
    const update = () => setTime(new Intl.DateTimeFormat("mn-MN", { timeZone: "Asia/Ulaanbaatar", hour: "2-digit", minute: "2-digit" }).format(new Date()));
    update();
    const timer = window.setInterval(update, 30_000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <header className="bank-header">
      <div className="bank-header-inner">
        <Link href="/" className="bank3-brand" aria-label="Bank3 нүүр хуудас"><BankMark /><span>Bank3<small>ИНТЕРНЭТ БАНК</small></span></Link>
        <nav className="bank-nav" aria-label="Үндсэн цэс">
          <Link href="/" className={active === "home" ? "is-active" : ""}><House size={16} />Нүүр хуудас</Link>
          <Link href="/transaction" className={active === "transaction" ? "is-active" : ""}><ArrowDownUp size={16} />Төлбөр</Link>
          <Link href="/transactions"><WalletCards size={16} />Үйлчилгээ<ChevronDown size={13} /></Link>
        </nav>
        <div className="header-tools">
          <span className="header-time">УБ <b>{time}</b></span>
          <button className="header-icon" aria-label="Мэдэгдэл" onClick={() => onNotice("Шинэ мэдэгдэл алга.")}><Bell size={18} /><i /></button>
          {user ? <button className="header-icon logout-icon" aria-label="Гарах" onClick={() => { logout(); onNotice("Системээс гарлаа."); }}><LogOut size={18} /></button> : null}
          <Link href={user ? "/profile" : "/login"} className="profile-chip"><span className="profile-avatar">{user?.firstname?.slice(0, 1) ?? "?"}</span><span><b>{user ? `${user.firstname} ${user.lastname}` : "Нэвтрээгүй"}</b><small>{user ? user.email : "Нэвтрэх"}</small></span><ChevronDown size={14} /></Link>
          <button className="mobile-menu" aria-label="Цэс" onClick={() => onNotice("Цэс нээгдлээ.")}><Menu size={20} /></button>
        </div>
      </div>
    </header>
  );
}

function AccountCard({ account, balanceVisible, onCopy, onNotice }: { account: BankAccount; balanceVisible: boolean; onCopy: () => void; onNotice: (message: string) => void }) {
  const [expanded, setExpanded] = useState(true);
  const number = String(account.account_number);
  const balance = Number(account.balance).toLocaleString("mn-MN");
  return (
    <article className="account-card">
      <button className="account-card-head" onClick={() => setExpanded(!expanded)} aria-expanded={expanded}>
        <span className="account-bank-icon"><Landmark size={16} /></span><span><b>Харилцах данс</b><small>{account.currency ?? "MNT"} · Банкны данс</small></span><ChevronDown size={15} className={expanded ? "rotate-icon" : ""} />
      </button>
      {expanded && <div className="account-card-info"><div className="account-number">{number}<button aria-label="Дансны дугаар хуулах" onClick={onCopy}><Copy size={13} /></button></div><div className="account-balance"><span>Боломжит үлдэгдэл</span><b>{balanceVisible ? balance : "••••••••"}<small>₮</small></b></div><button className="account-open" onClick={() => onNotice(`${number} дансны үлдэгдлийг API-аас шинэчиллээ.`)}>Дэлгэрэнгүй <ArrowRight size={13} /></button></div>}
    </article>
  );
}

function LeftSidebar({ balanceVisible, setBalanceVisible, onNotice }: { balanceVisible: boolean; setBalanceVisible: () => void; onNotice: (message: string) => void }) {
  const { user, account, refreshAccount } = useBankSession();
  const copyAccount = async () => {
    if (!account) { onNotice("Данс харахын тулд нэвтэрнэ үү."); return; }
    try { await navigator.clipboard.writeText(String(account.account_number)); onNotice("Дансны дугаар хуулагдлаа."); }
    catch { onNotice(`Дансны дугаар: ${account.account_number}`); }
  };
  const fullName = user ? `${user.firstname} ${user.lastname}`.trim() : "Зочин";
  const balance = account ? Number(account.balance).toLocaleString("mn-MN") : null;
  return (
    <aside className="left-rail">
      <section className="welcome-card"><div className="welcome-top"><span>Өдрийн мэнд</span><button className="quiet-icon" onClick={setBalanceVisible} aria-label={balanceVisible ? "Үлдэгдэл нуух" : "Үлдэгдэл харах"}>{balanceVisible ? <Eye size={16} /> : <EyeOff size={16} />}</button></div><h1>{fullName}</h1><span className="welcome-id">{user ? `Харилцагчийн дугаар · ${user.account_id}` : "Дансны мэдээлэл харахын тулд нэвтэрнэ үү"}</span><div className="total-balance"><span>Нийт үлдэгдэл</span><b>{balanceVisible ? balance ?? "—" : "••••••••"}<small>₮</small></b></div></section>
      <section className="quick-actions"><h2 className="rail-heading">Шуурхай үйлдэл</h2><div className="quick-grid">
        <button disabled title="Карт гаргагчийн үйлчилгээ холбогдоогүй"><span className="quick-icon coral"><CreditCard size={18} /></span>Карт</button>
        <button disabled title="Хадгаламжийн бүтээгдэхүүний үйлчилгээ холбогдоогүй"><span className="quick-icon violet"><Wallet size={18} /></span>Хадгаламж</button>
        <Link href="/support"><span className="quick-icon blue"><MoreHorizontal size={19} /></span>Бусад</Link>
        <Link href="/transaction"><span className="quick-icon mint"><ArrowDownUp size={18} /></span>Гүйлгээ</Link>
      </div></section>
      <section className="accounts-section"><div className="section-title-row"><h2 className="rail-heading">Миний данс</h2><button className="tiny-add" aria-label="Данс нэмэх" disabled title="Одоогоор харилцагч бүр нэг данстай"><Plus size={15} /></button></div><div className="subsection-label"><span>Харилцах данс</span>{account && <button onClick={() => void refreshAccount().then(() => onNotice("Дансны мэдээллийг шинэчиллээ.")).catch(() => onNotice("Дансны мэдээлэл шинэчилж чадсангүй."))}>Шинэчлэх <ChevronRight size={12} /></button>}</div>{account ? <AccountCard account={account} balanceVisible={balanceVisible} onCopy={copyAccount} onNotice={() => void refreshAccount().then(() => onNotice("Дансны мэдээллийг шинэчиллээ.")).catch(() => onNotice("Дансны мэдээлэл шинэчилж чадсангүй."))} /> : <p className="bank-empty">{user ? "Дансны мэдээлэл олдсонгүй." : <><Link href="/login">Нэвтэрч</Link> дансны мэдээллээ харах</>}</p>}</section>
      <section className="cards-section"><div className="section-title-row"><h2 className="rail-heading">Дебит карт</h2><button className="tiny-add" aria-label="Карт нэмэх" disabled title="Карт гаргагчийн үйлчилгээ холбогдоогүй"><Plus size={15} /></button></div><p className="bank-empty">Карт гаргагчийн холболт тохируулаагүй байна.</p></section>
      <section className="credit-section"><h2 className="rail-heading">Кредит карт</h2><p className="bank-empty">Кредит картын өгөгдөл backend API-д хараахан байхгүй.</p></section>
    </aside>
  );
}

function SecurityBanner() {
  return <div className="security-banner"><span className="security-icon"><ShieldCheck size={17} /></span><p><b>Аюулгүй байдлын сануулга</b><span>Шилжүүлгийн өдрийн лимит <strong>100,000,000₮</strong>.</span></p><button aria-label="Сануулах мэдээлэл" title="Аюулгүй байдлын мэдээлэл"><CircleHelp size={16} /></button></div>;
}

function ShortcutCards() {
  return <div className="shortcut-grid"><Link href="/transactions"><span className="shortcut-symbol lilac"><FileText size={19} /></span><span><b>Дансны хуулга</b><small>Орлого, зарлагаа харах</small></span><ArrowRight size={15} /></Link><button disabled title="Үүрэн холбооны үйлчилгээ үзүүлэгчийн API холбогдоогүй"><span className="shortcut-symbol amber"><Smartphone size={19} /></span><span><b>Нэгж, дата</b><small>Үйлчилгээ үзүүлэгч холбогдоогүй</small></span><ArrowRight size={15} /></button><Link href="/support"><span className="shortcut-symbol teal"><Headphones size={19} /></span><span><b>Тусламж</b><small>Хүсэлт илгээх</small></span><ArrowRight size={15} /></Link><Link href="/qr"><span className="shortcut-symbol lilac"><QrCode size={19} /></span><span><b>Нэхэмжлэх QR</b><small>QR код үүсгэх</small></span><ArrowRight size={15} /></Link><Link href="/qpay"><span className="shortcut-symbol teal"><QrCode size={19} /></span><span><b>QPay төлбөр</b><small>QR уншуулж төлөх</small></span><ArrowRight size={15} /></Link></div>;
}

function SavedRecipients() {
  const { user } = useBankSession();
  const [open, setOpen] = useState(true);
  const [rows, setRows] = useState<Array<{ id: number; account_number: string; label: string }>>([]);
  useEffect(() => {
    if (!user) return;
    void bankPost<typeof rows>("savedrecipients", { action: "list", account_id: user.account_id })
      .then((response) => setRows(response.data ?? []))
      .catch(() => setRows([]));
  }, [user]);
  const visibleRows = user ? rows : [];
  return <section className="saved-card"><button className="saved-title" onClick={() => setOpen(!open)} aria-expanded={open}><span><span className="saved-title-icon"><CalendarClock size={17} /></span><span><b>Хадгалсан хүлээн авагч</b><small>{visibleRows.length} данс</small></span></span><ChevronDown size={17} className={open ? "rotate-icon" : ""} /></button>{open && (visibleRows.length ? visibleRows.map((row) => <Link className="saved-recipient-row" href="/transaction" key={row.id}><span>{row.label}</span><small>{row.account_number}</small></Link>) : <p className="bank-empty">Хүлээн авагчийн дансаа гүйлгээний хуудсаас хадгална уу.</p>)}<Link className="manage-saved" href="/transaction">Шинэ гүйлгээ <ArrowRight size={14} /></Link></section>;
}

function CurrencyExchange() {
  return <section className="currency-card"><div className="currency-heading"><span className="currency-icon"><Globe2 size={17} /></span><span><b>Валютын ханш</b><small>Бодит цагийн мэдээлэл</small></span></div><p className="bank-empty">Ханшийн үйлчилгээ үзүүлэгч холбогдоогүй байна. Баталгаатай ханш иртэл ханш харуулахгүй.</p></section>;
}

function PromoCard() {
  return <Link className="promo-card" href="/support"><span className="promo-orbit orbit-one" /><span className="promo-orbit orbit-two" /><span className="promo-kicker"><Sparkles size={13} /> ТУСЛАМЖ</span><strong>Танд тусалъя.</strong><small>Асуулт, асуудлаа илгээж<br />хариуг нь хянаарай.</small><span className="promo-link">Хүсэлт илгээх <ArrowRight size={13} /></span></Link>;
}

function RightSidebar({ active }: { active: "home" | "transaction" }) {
  return <aside className="right-rail">{active === "home" ? <PromoCard /> : <DailyLimitCard />}<CurrencyExchange /><Link className="support-card" href="/support"><span className="support-icon"><MessageCircle size={17} /></span><span><b>Танд туслах уу?</b><small>Бидэнтэй холбогдох</small></span><ChevronRight size={15} /></Link></aside>;
}

function DailyLimitCard() {
  const { user } = useBankSession();
  const [limit, setLimit] = useState<{ limit: string; used: string; remaining: string; currency: string } | null>(null);
  useEffect(() => {
    if (!user) return;
    void bankPost<Array<{ limit: string; used: string; remaining: string; currency: string }>>("limit", { action: "getDailyLimit", account_id: user.account_id })
      .then((response) => setLimit(response.data?.[0] ?? null))
      .catch(() => setLimit(null));
  }, [user]);
  return <section className="limit-card"><div className="limit-head"><span className="limit-icon"><Activity size={17} /></span><span><b>Өдрийн гүйлгээний лимит</b><small>{limit ? `Үлдсэн ${Number(limit.remaining).toLocaleString("mn-MN")} ${limit.currency}` : "Нэвтэрч мэдээллээ хараарай"}</small></span><button aria-label="Лимитийн мэдээлэл" title="Өдрийн шилжүүлгийн хязгаар"><CircleHelp size={15} /></button></div><p className="bank-empty">{limit ? `Өдрийн ${Number(limit.limit).toLocaleString("mn-MN")} ${limit.currency} · Ашигласан ${Number(limit.used).toLocaleString("mn-MN")}` : "Нэвтэрсэн үед лимитийн мэдээлэл харагдана."}</p></section>;
}

export function BankPageFrame({ children, active = "home" }: { children: ReactNode; active?: "home" | "transaction" }) {
  const [notice, setNotice] = useState("");
  const [balanceVisible, setBalanceVisible] = useState(true);
  useEffect(() => { if (!notice) return; const timer = window.setTimeout(() => setNotice(""), 2800); return () => window.clearTimeout(timer); }, [notice]);
  return <div className="bank-app"><Header active={active} onNotice={setNotice} /><div className="bank-layout"><LeftSidebar balanceVisible={balanceVisible} setBalanceVisible={() => setBalanceVisible((visible) => !visible)} onNotice={setNotice} /><main className="center-column">{children}</main><RightSidebar active={active} /></div>{notice && <div className="bank-toast" role="status"><Check size={16} />{notice}<button onClick={() => setNotice("")} aria-label="Мэдэгдлийг хаах"><X size={14} /></button></div>}</div>;
}

export function HomeDashboard() {
  const { user, account } = useBankSession();
  const [balanceVisible, setBalanceVisible] = useState(true);
  const [notice, setNotice] = useState("");
  const [introDate, setIntroDate] = useState("");
  const [transactions, setTransactions] = useState<BankTransaction[]>([]);
  const [transactionsFor, setTransactionsFor] = useState<number | null>(null);
  const [statementMessage, setStatementMessage] = useState("");
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setIntroDate(new Intl.DateTimeFormat("mn-MN", { timeZone: "Asia/Ulaanbaatar", day: "2-digit", month: "short" }).format(new Date()));
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);
  useEffect(() => {
    if (!user || !account) return;
    let active = true;
    void bankPost<BankTransaction[]>("number", { action: "get_account_statement", account_id: user.account_id, account_number: account.account_number })
      .then((response) => { if (active) { setTransactions(response.data ?? []); setTransactionsFor(account.account_id); setStatementMessage(""); } })
      .catch((error: unknown) => { if (active) setStatementMessage(error instanceof BankApiError ? error.message : "Хуулга ачаалж чадсангүй."); });
    return () => { active = false; };
  }, [user, account]);
  useEffect(() => { if (!notice) return; const timer = window.setTimeout(() => setNotice(""), 2600); return () => window.clearTimeout(timer); }, [notice]);
  const fullName = user ? `${user.firstname} ${user.lastname}`.trim() : "зочин";
  const visibleTransactions = user && account?.account_id === transactionsFor ? transactions : [];
  const totalBalance = account ? Number(account.balance).toLocaleString("mn-MN") : "—";
  return <div className="bank-app"><Header active="home" onNotice={setNotice} /><div className="bank-layout"><LeftSidebar balanceVisible={balanceVisible} setBalanceVisible={() => setBalanceVisible(!balanceVisible)} onNotice={setNotice} /><main className="center-column"><SecurityBanner /><div className="home-intro"><div><span className="eyebrow">ТАНЫ САНХҮҮГИЙН ОРЧИН</span><h1>Өдрийн мэнд, {fullName}</h1><p>Өнөөдрийн санхүүгийн мэдээллээ нэг дороос хараарай.</p></div><span className="intro-date">{introDate}<small>УЛААНБААТАР</small></span></div><ShortcutCards /><SavedRecipients /><div className="home-lower"><section className="mini-overview"><div><span className="mini-icon"><WalletCards size={16} /></span><span><b>Миний санхүү</b><small>Дансны тойм</small></span><ArrowRight size={15} /></div><strong>{balanceVisible ? `${totalBalance} ₮` : "••••••••"}</strong><small>{account ? "Backend дансны үлдэгдэл" : "Нэвтэрч дансаа холбоно уу"}</small></section><section className="mini-overview mini-overview-accent"><div><span className="mini-icon"><ReceiptText size={16} /></span><span><b>Сүүлийн гүйлгээ</b><small>Backend хуулгын мэдээлэл</small></span><Link href="/transactions" aria-label="Гүйлгээний хуулга"><ArrowRight size={15} /></Link></div><strong>{visibleTransactions.length} <small>гүйлгээ</small></strong><small>{statementMessage || (user && account ? "Шинэчилсэн дансны хуулга" : "Хуулга харахын тулд нэвтэрнэ үү")}</small></section></div></main><RightSidebar active="home" /></div>{notice && <div className="bank-toast" role="status"><Check size={16} />{notice}<button onClick={() => setNotice("")} aria-label="Мэдэгдлийг хаах"><X size={14} /></button></div>}</div>;
}

function Breadcrumb() { return <div className="breadcrumb"><Link href="/"><House size={14} />Нүүр хуудас</Link><ChevronRight size={13} /><span>Гүйлгээ</span></div>; }

export function TransactionDashboard() {
  const router = useRouter();
  const { user, account: ownAccount, refreshAccount } = useBankSession();
  const [balanceVisible, setBalanceVisible] = useState(true);
  const [kind, setKind] = useState<"other" | "own">("other");
  const [account, setAccount] = useState("");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [transferBusy, setTransferBusy] = useState(false);
  const [savedRecipients, setSavedRecipients] = useState<Array<{ id: number; account_number: string; label: string }>>([]);
  const [savedOpen, setSavedOpen] = useState(true);
  const [notice, setNotice] = useState("");
  const [recipientName, setRecipientName] = useState("");
  const [lookupError, setLookupError] = useState("");
  const [lookupBusy, setLookupBusy] = useState(false);
  const [transferSuccess, setTransferSuccess] = useState<{ recipient: string; amount: string; transactionId: number | null } | null>(null);
  useEffect(() => { if (!notice) return; const timer = window.setTimeout(() => setNotice(""), 2600); return () => window.clearTimeout(timer); }, [notice]);
  useEffect(() => {
    if (!transferSuccess) return;
    const timer = window.setTimeout(() => router.replace("/"), 5000);
    return () => window.clearTimeout(timer);
  }, [transferSuccess, router]);
  useEffect(() => {
    if (!user) return;
    void bankPost<typeof savedRecipients>("savedrecipients", { action: "list", account_id: user.account_id })
      .then((response) => setSavedRecipients(response.data ?? []))
      .catch(() => setSavedRecipients([]));
  }, [user]);
  const options = [
    { label: "IBAN лавлах", icon: Search }, { label: "Гадаад гүйлгээ", icon: Globe2 },
    { label: "Гүйлгээний загвар", icon: FileClock }, { label: "Захиалгат шилжүүлэг", icon: CalendarClock },
  ];
  const lookupRecipient = async () => {
    if (!account.trim()) { setLookupError("Дансны дугаар оруулна уу."); return; }
    setLookupBusy(true);
    setLookupError("");
    try {
      if (!user) throw new Error("Данс шалгахын тулд нэвтэрнэ үү.");
      const response = await bankPost<Array<{ account_number: string | number; fullname: string }>>("getusername", { action: "getUserName", account_id: user.account_id, account_number: account.trim() });
      setRecipientName(response.data?.[0]?.fullname ?? "");
      if (!response.data?.[0]?.fullname) setLookupError("Энэ дансны эзэмшигч олдсонгүй.");
    } catch (error) {
      setRecipientName("");
      setLookupError(error instanceof Error ? error.message : "Данс шалгаж чадсангүй.");
    } finally { setLookupBusy(false); }
  };
  const saveRecipient = async () => {
    if (!user || !recipientName || !account.trim()) return;
    try {
      const response = await bankPost<typeof savedRecipients>("savedrecipients", {
        action: "add", account_id: user.account_id, account_number: account.trim(), label: recipientName,
      });
      setSavedRecipients((rows) => [...rows.filter((row) => row.account_number !== account.trim()), ...(response.data ?? [])]);
      setNotice("Хүлээн авагчийг хадгаллаа.");
    } catch (error) { setLookupError(error instanceof Error ? error.message : "Хүлээн авагч хадгалж чадсангүй."); }
  };
  const removeRecipient = async (id: number) => {
    if (!user) return;
    try {
      await bankPost("savedrecipients", { action: "delete", account_id: user.account_id, id });
      setSavedRecipients((rows) => rows.filter((row) => row.id !== id));
      setNotice("Хадгалсан хүлээн авагчийг устгалаа.");
    } catch (error) { setLookupError(error instanceof Error ? error.message : "Хүлээн авагч устгаж чадсангүй."); }
  };
  const submitTransfer = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user || !ownAccount) { setLookupError("Шилжүүлэг хийхийн тулд нэвтэрч дансаа холбоно уу."); return; }
    setTransferBusy(true); setLookupError("");
    try {
      const response = await bankPost<Array<{ transaction_id: number; recipient_name: string }>>("transaction", {
        action: "transfer", account_id: user.account_id, account_number: ownAccount.account_number,
        recipient_account_number: account.trim(), amount, description: description.trim(),
      });
      void refreshAccount().catch(() => undefined);
      setTransferSuccess({
        recipient: response.data?.[0]?.recipient_name ?? (recipientName || "Хүлээн авагч"),
        amount,
        transactionId: response.data?.[0]?.transaction_id ?? null,
      });
      setAmount(""); setDescription("");
    } catch (error) { setLookupError(error instanceof Error ? error.message : "Шилжүүлэг амжилтгүй."); }
    finally { setTransferBusy(false); }
  };
  const visibleSavedRecipients = user ? savedRecipients : [];
  return (
    <div className="bank-app">
      <Header active="transaction" onNotice={setNotice} />
      <div className="bank-layout">
        <LeftSidebar balanceVisible={balanceVisible} setBalanceVisible={() => setBalanceVisible(!balanceVisible)} onNotice={setNotice} />
        <main className="center-column transaction-column">
          <Breadcrumb /><SecurityBanner />
          <section className="transfer-panel">
            <div className="transfer-top"><Link href="/" className="back-button" aria-label="Буцах"><ArrowLeft size={18} /></Link><div><span className="eyebrow">ШИЛЖҮҮЛЭГ</span><h1>Гүйлгээ</h1></div></div>
            <div className="transfer-tabs"><button className={kind === "other" ? "active" : ""} onClick={() => setKind("other")}>Бусад руу</button><button className={kind === "own" ? "active" : ""} onClick={() => setKind("own")} disabled title="Одоогоор нэг харилцах данстай.">Өөрийн данс руу</button></div>
            <label className="account-input-label" htmlFor="recipient-account">{kind === "own" ? "Өөрийн данс" : "Хүлээн авагчийн дансны дугаар"}</label>
            <div className="account-input"><Landmark size={18} /><input id="recipient-account" value={account} onChange={(event) => { setAccount(event.target.value); setRecipientName(""); setLookupError(""); }} placeholder="Дансны дугаар" autoComplete="off" /><button onClick={() => void lookupRecipient()} disabled={lookupBusy} aria-label="Данс шалгах"><Search size={16} /></button></div>
            {recipientName && <p className="api-result">Хүлээн авагч: <b>{recipientName}</b></p>}
            {lookupError && <p className="api-error" role="alert">{lookupError}</p>}
            <button className="lookup-button" onClick={() => void lookupRecipient()} disabled={lookupBusy || kind === "own"}>{lookupBusy ? "Шалгаж байна…" : "Дансны эзэмшигч шалгах"}</button>
            <form className="transfer-submit-form" onSubmit={submitTransfer}>
              <div className="transfer-fields"><label>Дүн<input type="number" min="0.01" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="0 ₮" required /></label><label>Гүйлгээний утга<input type="text" maxLength={240} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Гүйлгээний утга" /></label></div>
              <button className="transfer-submit-disabled" type="submit" disabled={transferBusy || !user || !recipientName}><Send size={16} />{transferBusy ? "Шилжүүлж байна…" : "Мөнгө шилжүүлэх"}</button>
            </form>
            {recipientName && <button className="lookup-button" onClick={() => void saveRecipient()}>Хүлээн авагч хадгалах</button>}
            <div className="transfer-saved"><button className="transfer-saved-heading" onClick={() => setSavedOpen(!savedOpen)} aria-expanded={savedOpen}><span><span className="saved-title-icon"><CalendarClock size={16} /></span><b>Хадгалсан хүлээн авагч</b><small>{visibleSavedRecipients.length} данс</small></span><ChevronDown size={16} className={savedOpen ? "rotate-icon" : ""} /></button>{savedOpen && (visibleSavedRecipients.length ? visibleSavedRecipients.map((row) => <div className="saved-recipient-entry" key={row.id}><button className="saved-recipient-row" onClick={() => { setAccount(row.account_number); setRecipientName(row.label); setLookupError(""); }}><span>{row.label}</span><small>{row.account_number}</small></button><button className="saved-recipient-delete" aria-label={`${row.label} устгах`} title="Хадгалсан хүлээн авагч устгах" onClick={() => void removeRecipient(row.id)}><X size={13} /></button></div>) : <p className="bank-empty">Хүлээн авагчийн дансаа шалгаад хадгалах боломжтой.</p>)}</div>
            <div className="transaction-options">{options.map(({ label, icon: Icon }) => <button key={label} onClick={() => setNotice(`${label}: энэ үйлчилгээний backend endpoint байхгүй.`)}><span><Icon size={17} />{label}</span><ArrowRight size={15} /></button>)}</div>
            {!user && <p className="api-warning"><Link href="/login">Нэвтэрч</Link> байж дансны мэдээллээ шалгана уу.</p>}
          </section>
        </main>
        <RightSidebar active="transaction" />
      </div>
      {notice && <div className="bank-toast" role="status"><Check size={16} />{notice}<button onClick={() => setNotice("")} aria-label="Мэдэгдлийг хаах"><X size={14} /></button></div>}
      {transferSuccess && <div className="transfer-success-backdrop"><section className="transfer-success-dialog" role="dialog" aria-modal="true" aria-labelledby="transfer-success-title"><span className="transfer-success-icon"><Check size={25} /></span><h2 id="transfer-success-title">Шилжүүлэг амжилттай</h2><p>{Number(transferSuccess.amount).toLocaleString("mn-MN")} ₮ шилжүүллээ.</p><dl><div><dt>Хүлээн авагч</dt><dd>{transferSuccess.recipient}</dd></div>{transferSuccess.transactionId !== null && <div><dt>Гүйлгээний дугаар</dt><dd>{transferSuccess.transactionId}</dd></div>}</dl><button onClick={() => router.replace("/")}>Нүүр хуудас руу буцах</button><small>5 секундын дараа нүүр хуудас нээгдэнэ.</small></section></div>}
    </div>
  );
}
