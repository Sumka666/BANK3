"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import {
  Activity, ArrowDownUp, ArrowLeft, ArrowRight, Bell, Bookmark,
  CalendarClock, Check, ChevronDown, ChevronRight, CircleHelp, Copy,
  CreditCard, Eye, EyeOff, FileClock, FileText, Globe2, Headphones, House,
  Landmark, LogOut, Menu, MessageCircle, MoreHorizontal, Plus, ReceiptText,
  Search, ShieldCheck, Smartphone, Sparkles, Wallet, WalletCards, X,
} from "lucide-react";
import { BankApiError, bankPost, type BankAccount, type BankTransaction } from "@/lib/bank-api";
import { useBankSession } from "@/components/bank-session";

const exchangeRows = [
  ["USD", "3,568.00", "3,590.00"], ["EUR", "3,875.00", "3,950.00"],
  ["CNY", "493.00", "505.00"], ["KRW", "2.42", "2.68"],
  ["JPY", "23.10", "24.20"], ["RUB", "37.60", "40.00"],
  ["GBP", "4,510.00", "4,640.00"], ["CHF", "4,050.00", "4,180.00"],
];

export function BankMark({ small = false }: { small?: boolean }) {
  return <span className={`bank-mark${small ? " bank-mark-small" : ""}`} aria-hidden="true"><span>G</span></span>;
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
        <Link href="/" className="golomt-brand" aria-label="Голомт банк нүүр хуудас"><BankMark /><span>ГОЛОМТ<small>БАНК</small></span></Link>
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
  const { user, account } = useBankSession();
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
        <button onClick={() => onNotice("Картын үйлчилгээг сонголоо.")}><span className="quick-icon coral"><CreditCard size={18} /></span>Карт</button>
        <button onClick={() => onNotice("Хадгаламжийн үйлчилгээг сонголоо.")}><span className="quick-icon violet"><Wallet size={18} /></span>Хадгаламж</button>
        <button onClick={() => onNotice("Бусад үйлчилгээг сонголоо.")}><span className="quick-icon blue"><MoreHorizontal size={19} /></span>Бусад</button>
        <Link href="/transaction"><span className="quick-icon mint"><ArrowDownUp size={18} /></span>Гүйлгээ</Link>
      </div></section>
      <section className="accounts-section"><div className="section-title-row"><h2 className="rail-heading">Миний данс</h2><button className="tiny-add" aria-label="Данс нэмэх" onClick={() => onNotice("Энэ backend-д данс үүсгэх API байхгүй.")}><Plus size={15} /></button></div><div className="subsection-label"><span>Харилцах данс</span>{account && <button onClick={() => onNotice("Дансны мэдээлэл backend-ээс ачаалагдсан.")}>Шинэчлэх <ChevronRight size={12} /></button>}</div>{account ? <AccountCard account={account} balanceVisible={balanceVisible} onCopy={copyAccount} onNotice={onNotice} /> : <p className="bank-empty">{user ? "Дансны мэдээлэл олдсонгүй." : <><Link href="/login">Нэвтэрч</Link> дансны мэдээллээ харах</>}</p>}</section>
      <section className="cards-section"><div className="section-title-row"><h2 className="rail-heading">Дебит карт</h2><button className="tiny-add" aria-label="Карт нэмэх" onClick={() => onNotice("Backend-д картын жагсаалт, карт үүсгэх API алга.")}><Plus size={15} /></button></div><p className="bank-empty">Картын өгөгдөл backend API-д хараахан байхгүй.</p></section>
      <section className="credit-section"><h2 className="rail-heading">Кредит карт</h2><p className="bank-empty">Кредит картын өгөгдөл backend API-д хараахан байхгүй.</p></section>
    </aside>
  );
}

function SecurityBanner() {
  return <div className="security-banner"><span className="security-icon"><ShieldCheck size={17} /></span><p><b>Аюулгүй байдлын сануулга</b><span>Таны нэвтэрсэн төхөөрөмж баталгаажаагүй тул гүйлгээ хийх дээд лимит <strong>1,000,000₮</strong> байна.</span></p><button aria-label="Сануулах мэдээлэл" title="Аюулгүй байдлын мэдээлэл"><CircleHelp size={16} /></button></div>;
}

function ShortcutCards({ onNotice }: { onNotice: (message: string) => void }) {
  return <div className="shortcut-grid"><Link href="/transactions"><span className="shortcut-symbol lilac"><FileText size={19} /></span><span><b>Дансны хуулга</b><small>Орлого, зарлагаа харах</small></span><ArrowRight size={15} /></Link><button onClick={() => onNotice("Нэгж, дата цэнэглэх backend API байхгүй.")}><span className="shortcut-symbol amber"><Smartphone size={19} /></span><span><b>Нэгж, дата</b><small>API холбогдоогүй</small></span><ArrowRight size={15} /></button><button onClick={() => onNotice("Тусламжийн төвийн backend API байхгүй.")}><span className="shortcut-symbol teal"><Headphones size={19} /></span><span><b>Тусламж</b><small>API холбогдоогүй</small></span><ArrowRight size={15} /></button></div>;
}

function SavedRecipients() {
  const [open, setOpen] = useState(true);
  return <section className="saved-card"><button className="saved-title" onClick={() => setOpen(!open)} aria-expanded={open}><span><span className="saved-title-icon"><CalendarClock size={17} /></span><span><b>Тогтмол гүйлгээ</b><small>Хадгалсан хүлээн авагч</small></span></span><ChevronDown size={17} className={open ? "rotate-icon" : ""} /></button>{open && <p className="bank-empty">Хүлээн авагч хадгалах API одоогоор алга.</p>}<Link className="manage-saved" href="/transaction">Шинэ гүйлгээ <ArrowRight size={14} /></Link></section>;
}

function CurrencyExchange() {
  const [cash, setCash] = useState(false);
  const displayedRows = exchangeRows.map(([currency, buy, sell]) => {
    if (!cash) return [currency, buy, sell];
    const format = (value: string, spread: number) => (Number(value.replaceAll(",", "")) * spread).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return [currency, format(buy, 0.996), format(sell, 1.004)];
  });
  return <section className="currency-card"><div className="currency-heading"><span className="currency-icon"><Globe2 size={17} /></span><span><b>Валютын ханш · жишээ</b><small>Backend ханшийн API алга</small></span><button aria-label="Ханшийн мэдээлэл" title="Жишээ өгөгдөл"><Activity size={15} /></button></div><div className="currency-toggle"><button className={!cash ? "selected" : ""} onClick={() => setCash(false)}>Бэлэн бус</button><button className={cash ? "selected" : ""} onClick={() => setCash(true)}>Бэлэн</button></div><div className="currency-table"><div className="currency-row currency-label"><span>Валют</span><span>Банк авах</span><span>Банк зарах</span></div>{displayedRows.map(([currency, buy, sell]) => <div className="currency-row" key={currency}><span className="currency-name"><i className={`currency-flag flag-${currency.toLowerCase()}`} />{currency}</span><span>{buy}</span><span>{sell}</span></div>)}</div><button className="currency-more" onClick={() => setCash((value) => !value)}>Бэлэн / бэлэн бус ханш солих <ArrowRight size={14} /></button></section>;
}

function PromoCard({ onNotice }: { onNotice: (message: string) => void }) {
  return <button className="promo-card" onClick={() => onNotice("Голомт банкны урамшуулал")}><span className="promo-orbit orbit-one" /><span className="promo-orbit orbit-two" /><span className="promo-kicker"><Sparkles size={13} /> ГОЛОМТЫН БОЛОМЖ</span><strong>Өдөр бүр<br />шинэ боломж.</strong><small>Дижитал банкны үйлчилгээгээ<br />нэг дороос ашиглаарай.</small><span className="promo-link">Дэлгэрэнгүй <ArrowRight size={13} /></span></button>;
}

function RightSidebar({ active, onNotice }: { active: "home" | "transaction"; onNotice: (message: string) => void }) {
  return <aside className="right-rail">{active === "home" ? <PromoCard onNotice={onNotice} /> : <DailyLimitCard />}<CurrencyExchange /><div className="support-card"><span className="support-icon"><MessageCircle size={17} /></span><span><b>Танд туслах уу?</b><small>Бидэнтэй холбогдох</small></span><ChevronRight size={15} /></div></aside>;
}

function DailyLimitCard() {
  return <section className="limit-card"><div className="limit-head"><span className="limit-icon"><Activity size={17} /></span><span><b>Өдрийн гүйлгээний лимит</b><small>Лимитийн API холбогдоогүй</small></span><button aria-label="Лимитийн мэдээлэл" title="Backend-д өдрийн лимитийн endpoint алга"><CircleHelp size={15} /></button></div><p className="bank-empty">Лимитийн мэдээллийг серверээс авах боломжгүй.</p></section>;
}

export function BankPageFrame({ children, active = "home" }: { children: ReactNode; active?: "home" | "transaction" }) {
  const [notice, setNotice] = useState("");
  const [balanceVisible, setBalanceVisible] = useState(true);
  useEffect(() => { if (!notice) return; const timer = window.setTimeout(() => setNotice(""), 2800); return () => window.clearTimeout(timer); }, [notice]);
  return <div className="bank-app"><Header active={active} onNotice={setNotice} /><div className="bank-layout"><LeftSidebar balanceVisible={balanceVisible} setBalanceVisible={() => setBalanceVisible((visible) => !visible)} onNotice={setNotice} /><main className="center-column">{children}</main><RightSidebar active={active} onNotice={setNotice} /></div>{notice && <div className="bank-toast" role="status"><Check size={16} />{notice}<button onClick={() => setNotice("")} aria-label="Мэдэгдлийг хаах"><X size={14} /></button></div>}</div>;
}

export function HomeDashboard() {
  const { user, account } = useBankSession();
  const [balanceVisible, setBalanceVisible] = useState(true);
  const [notice, setNotice] = useState("");
  const [transactions, setTransactions] = useState<BankTransaction[]>([]);
  const [statementMessage, setStatementMessage] = useState("");
  useEffect(() => {
    if (!user || !account) { setTransactions([]); return; }
    let active = true;
    void bankPost<BankTransaction[]>("number", { action: "get_account_statement", account_id: user.account_id, account_number: account.account_number })
      .then((response) => { if (active) { setTransactions(response.data ?? []); setStatementMessage(""); } })
      .catch((error: unknown) => { if (active) setStatementMessage(error instanceof BankApiError ? error.message : "Хуулга ачаалж чадсангүй."); });
    return () => { active = false; };
  }, [user, account]);
  useEffect(() => { if (!notice) return; const timer = window.setTimeout(() => setNotice(""), 2600); return () => window.clearTimeout(timer); }, [notice]);
  const fullName = user ? `${user.firstname} ${user.lastname}`.trim() : "зочин";
  const totalBalance = account ? Number(account.balance).toLocaleString("mn-MN") : "—";
  return <div className="bank-app"><Header active="home" onNotice={setNotice} /><div className="bank-layout"><LeftSidebar balanceVisible={balanceVisible} setBalanceVisible={() => setBalanceVisible(!balanceVisible)} onNotice={setNotice} /><main className="center-column"><SecurityBanner /><div className="home-intro"><div><span className="eyebrow">ТАНЫ САНХҮҮГИЙН ОРЧИН</span><h1>Өдрийн мэнд, {fullName}</h1><p>Өнөөдрийн санхүүгийн мэдээллээ нэг дороос хараарай.</p></div><span className="intro-date">{new Intl.DateTimeFormat("mn-MN", { timeZone: "Asia/Ulaanbaatar", day: "2-digit", month: "short" }).format(new Date())}<small>УЛААНБААТАР</small></span></div><ShortcutCards onNotice={setNotice} /><SavedRecipients /><button className="customize-button" onClick={() => setNotice("Виджетийн тохиргооны API одоогоор байхгүй.")}><Sparkles size={15} />Виджет тохируулах</button><div className="home-lower"><section className="mini-overview"><div><span className="mini-icon"><WalletCards size={16} /></span><span><b>Миний санхүү</b><small>Дансны тойм</small></span><ArrowRight size={15} /></div><strong>{balanceVisible ? `${totalBalance} ₮` : "••••••••"}</strong><small>{account ? "Backend дансны үлдэгдэл" : "Нэвтэрч дансаа холбоно уу"}</small></section><section className="mini-overview mini-overview-accent"><div><span className="mini-icon"><ReceiptText size={16} /></span><span><b>Сүүлийн гүйлгээ</b><small>Backend хуулгын мэдээлэл</small></span><Link href="/transactions" aria-label="Гүйлгээний хуулга"><ArrowRight size={15} /></Link></div><strong>{transactions.length} <small>гүйлгээ</small></strong><small>{statementMessage || (user && account ? "Шинэчилсэн дансны хуулга" : "Хуулга харахын тулд нэвтэрнэ үү")}</small></section></div></main><RightSidebar active="home" onNotice={setNotice} /></div>{notice && <div className="bank-toast" role="status"><Check size={16} />{notice}<button onClick={() => setNotice("")} aria-label="Мэдэгдлийг хаах"><X size={14} /></button></div>}</div>;
}

function Breadcrumb() { return <div className="breadcrumb"><Link href="/"><House size={14} />Нүүр хуудас</Link><ChevronRight size={13} /><span>Гүйлгээ</span></div>; }

export function TransactionDashboard() {
  const { user } = useBankSession();
  const [balanceVisible, setBalanceVisible] = useState(true);
  const [kind, setKind] = useState<"other" | "own">("other");
  const [account, setAccount] = useState("");
  const [savedOpen, setSavedOpen] = useState(true);
  const [notice, setNotice] = useState("");
  const [recipientName, setRecipientName] = useState("");
  const [lookupError, setLookupError] = useState("");
  const [lookupBusy, setLookupBusy] = useState(false);
  useEffect(() => { if (!notice) return; const timer = window.setTimeout(() => setNotice(""), 2600); return () => window.clearTimeout(timer); }, [notice]);
  const options = [
    { label: "IBAN лавлах", icon: Search }, { label: "Гадаад гүйлгээ", icon: Globe2 },
    { label: "Гүйлгээний загвар", icon: FileClock }, { label: "Захиалгат шилжүүлэг", icon: CalendarClock },
  ];
  const lookupRecipient = async () => {
    if (!account.trim()) { setLookupError("Дансны дугаар оруулна уу."); return; }
    setLookupBusy(true);
    setLookupError("");
    try {
      const response = await bankPost<Array<{ account_number: string | number; fullname: string }>>("getusername", { action: "getUserName", account_number: account.trim() });
      setRecipientName(response.data?.[0]?.fullname ?? "");
      if (!response.data?.[0]?.fullname) setLookupError("Энэ дансны эзэмшигч олдсонгүй.");
    } catch (error) {
      setRecipientName("");
      setLookupError(error instanceof Error ? error.message : "Данс шалгаж чадсангүй.");
    } finally { setLookupBusy(false); }
  };
  return (
    <div className="bank-app">
      <Header active="transaction" onNotice={setNotice} />
      <div className="bank-layout">
        <LeftSidebar balanceVisible={balanceVisible} setBalanceVisible={() => setBalanceVisible(!balanceVisible)} onNotice={setNotice} />
        <main className="center-column transaction-column">
          <Breadcrumb /><SecurityBanner />
          <section className="transfer-panel">
            <div className="transfer-top"><Link href="/" className="back-button" aria-label="Буцах"><ArrowLeft size={18} /></Link><div><span className="eyebrow">ШИЛЖҮҮЛЭГ</span><h1>Гүйлгээ</h1></div></div>
            <div className="transfer-tabs"><button className={kind === "other" ? "active" : ""} onClick={() => setKind("other")}>Бусад руу</button><button className={kind === "own" ? "active" : ""} onClick={() => setKind("own")}>Өөрийн данс руу</button></div>
            <label className="account-input-label" htmlFor="recipient-account">{kind === "own" ? "Өөрийн данс" : "Хүлээн авагчийн дансны дугаар"}</label>
            <div className="account-input"><Landmark size={18} /><input id="recipient-account" value={account} onChange={(event) => { setAccount(event.target.value); setRecipientName(""); setLookupError(""); }} placeholder="Дансны дугаар" autoComplete="off" /><button onClick={() => void lookupRecipient()} disabled={lookupBusy} aria-label="Данс шалгах"><Search size={16} /></button></div>
            {recipientName && <p className="api-result">Хүлээн авагч: <b>{recipientName}</b></p>}
            {lookupError && <p className="api-error" role="alert">{lookupError}</p>}
            <button className="lookup-button" onClick={() => void lookupRecipient()} disabled={lookupBusy || kind === "own"}>{lookupBusy ? "Шалгаж байна…" : "Дансны эзэмшигч шалгах"}</button>
            <div className="transfer-fields"><label>Дүн<input type="number" min="1" step="1" placeholder="0 ₮" /></label><label>Гүйлгээний утга<input type="text" maxLength={120} placeholder="Гүйлгээний утга" /></label></div>
            <p className="api-warning">Гүйлгээ хийх backend endpoint одоогоор хэрэгжээгүй. Мөнгө шилжүүлэхийг энэ хэсэгт илгээхгүй.</p>
            <button className="transfer-submit-disabled" disabled title="Backend transaction API хараахан байхгүй"><Send size={16} />Мөнгө шилжүүлэх боломжгүй</button>
            <div className="transfer-saved"><button className="transfer-saved-heading" onClick={() => setSavedOpen(!savedOpen)} aria-expanded={savedOpen}><span><span className="saved-title-icon"><CalendarClock size={16} /></span><b>Тогтмол гүйлгээ</b><small>API холболт</small></span><ChevronDown size={16} className={savedOpen ? "rotate-icon" : ""} /></button>{savedOpen && <p className="bank-empty">Хүлээн авагчийн жагсаалт хадгалах endpoint backend-д байхгүй.</p>}</div>
            <div className="transaction-options">{options.map(({ label, icon: Icon }) => <button key={label} onClick={() => setNotice(`${label}: энэ үйлчилгээний backend endpoint байхгүй.`)}><span><Icon size={17} />{label}</span><ArrowRight size={15} /></button>)}</div>
            {!user && <p className="api-warning"><Link href="/login">Нэвтэрч</Link байж дансны мэдээллээ шалгана уу.</p>}
          </section>
        </main>
        <RightSidebar active="transaction" onNotice={setNotice} />
      </div>
      {notice && <div className="bank-toast" role="status"><Check size={16} />{notice}<button onClick={() => setNotice("")} aria-label="Мэдэгдлийг хаах"><X size={14} /></button></div>}
    </div>
  );
}
