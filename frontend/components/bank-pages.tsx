"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { ArrowDownLeft, ArrowUpRight, FileText, RefreshCw, UserRound, ShieldCheck, QrCode, LifeBuoy } from "lucide-react";
import { bankPost, passwordDigest, type BankTransaction } from "@/lib/bank-api";
import { BankPageFrame } from "@/components/banking";
import { useBankSession } from "@/components/bank-session";

function PageHeading({ icon, title, subtitle }: { icon: ReactNode; title: string; subtitle: string }) {
  return <div className="bank-page-heading"><span className="eyebrow">БАНКНЫ ҮЙЛЧИЛГЭЭ</span><h1>{icon} {title}</h1><p>{subtitle}</p></div>;
}

export function TransactionsDashboard() {
  const { user, account, loading: sessionLoading } = useBankSession();
  const [rows, setRows] = useState<BankTransaction[]>([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState("all");
  const [reload, setReload] = useState(0);
  const [rowsFor, setRowsFor] = useState<number | null>(null);

  useEffect(() => {
    if (!user || !account) return;
    let active = true;
    void bankPost<BankTransaction[]>("number", { action: "get_account_statement", account_id: user.account_id, account_number: account.account_number })
      .then((response) => { if (active) { setRows(response.data ?? []); setRowsFor(account.account_id); setError(""); } })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "Хуулга ачаалж чадсангүй."); })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [user, account, reload]);

  const currentRows = useMemo(() => account?.account_id === rowsFor ? rows : [], [account?.account_id, rows, rowsFor]);
  const filteredRows = useMemo(() => currentRows.filter((row) => {
    const text = `${row.description ?? ""} ${row.transaction_id} ${row.transaction_type} ${row.status}`.toLowerCase();
    const matchesQuery = text.includes(query.toLowerCase());
    const income = /income|credit|орлого|opening_balance|deposit/i.test(row.transaction_type);
    return matchesQuery && (kind === "all" || (kind === "income" ? income : !income));
  }), [currentRows, query, kind]);

  return <BankPageFrame><PageHeading icon={<FileText size={17} />} title="Дансны хуулга" subtitle="Гүйлгээний мэдээллийг банкны API-аас ачаална." />
    {!user && !sessionLoading && <section className="bank-content-card"><p className="bank-empty">Хуулга харахын тулд <Link href="/login">нэвтэрнэ үү</Link>.</p></section>}
    {user && !account && !sessionLoading && <section className="bank-content-card"><p className="bank-empty">Таны дансны мэдээлэл олдсонгүй.</p></section>}
    {user && account && <section className="bank-content-card">
      <div className="bank-filter-row"><input aria-label="Гүйлгээ хайх" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Гүйлгээний утгаар хайх" /><select aria-label="Гүйлгээний төрөл" value={kind} onChange={(event) => setKind(event.target.value)}><option value="all">Бүх гүйлгээ</option><option value="income">Орлого</option><option value="expense">Зарлага</option></select><button className="lookup-button" onClick={() => { setBusy(true); setError(""); setReload((value) => value + 1); }} disabled={busy}><RefreshCw size={13} /> {busy ? "Ачаалж байна" : "Шинэчлэх"}</button></div>
      {error && <p className="api-error" role="alert">{error}</p>}
      {busy ? <p className="bank-empty">Гүйлгээний хуулгыг ачаалж байна…</p> : filteredRows.length === 0 ? <p className="bank-empty">{currentRows.length ? "Хайлтад тохирох гүйлгээ алга." : "Энэ дансанд гүйлгээний мэдээлэл алга."}</p> : <table className="bank-page-table"><thead><tr><th>Огноо</th><th>Тайлбар</th><th>Төлөв</th><th>Дүн</th><th>Үлдэгдэл</th></tr></thead><tbody>{filteredRows.map((row) => { const income = /income|credit|орлого|opening_balance|deposit/i.test(row.transaction_type); return <tr key={row.transaction_id}><td>{row.created_at ?? "—"}</td><td>{row.description || row.transaction_type || "Гүйлгээ"}<small className="table-subline">Данс · {row.default_account_id}</small></td><td>{row.status || "—"}</td><td className={income ? "amount-income" : "amount-expense"}>{income ? <ArrowDownLeft size={12} /> : <ArrowUpRight size={12} />}{Number(row.amount).toLocaleString("mn-MN")} {row.currency}</td><td>{Number(row.balance).toLocaleString("mn-MN")} ₮</td></tr>; })}</tbody></table>}
    </section>}
  </BankPageFrame>;
}

export function ProfileDashboard() {
  const session = useBankSession();
  return <ProfileEditor key={session.user?.account_id ?? "guest"} {...session} />;
}

function ProfileEditor({ user, account, setUser, logout }: ReturnType<typeof useBankSession>) {
  const [firstname, setFirstname] = useState(user?.firstname ?? "");
  const [lastname, setLastname] = useState(user?.lastname ?? "");
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);

  const saveProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user) return;
    setBusy(true); setMessage(""); setIsError(false);
    try {
      const response = await bankPost<Array<{ account_id: number; firstname: string; lastname: string }>>("updateuser", { action: "updateUser", account_id: user.account_id, firstname: firstname.trim(), lastname: lastname.trim() });
      const updated = response.data?.[0];
      if (!updated) throw new Error("Шинэчилсэн мэдээлэл ирсэнгүй.");
      setUser({ ...user, firstname: updated.firstname, lastname: updated.lastname });
      setMessage("Хувийн мэдээллийг шинэчиллээ.");
    } catch (reason) { setIsError(true); setMessage(reason instanceof Error ? reason.message : "Мэдээлэл хадгалж чадсангүй."); }
    finally { setBusy(false); }
  };
  const changePassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user) return;
    setBusy(true); setMessage(""); setIsError(false);
    try {
      const [oldHash, newHash] = await Promise.all([passwordDigest(oldPassword), passwordDigest(newPassword)]);
      await bankPost("changepassword", { action: "changePassword", account_id: user.account_id, old_password: oldHash, new_password: newHash });
      setOldPassword(""); setNewPassword(""); setMessage("Нууц үгийг шинэчиллээ.");
    } catch (reason) { setIsError(true); setMessage(reason instanceof Error ? reason.message : "Нууц үг шинэчилж чадсангүй."); }
    finally { setBusy(false); }
  };

  return <BankPageFrame><PageHeading icon={<UserRound size={17} />} title="Миний профайл" subtitle="Хувийн мэдээллээ банкны бүртгэлтэй синхрончилно." />
    {!user ? <section className="bank-content-card"><p className="bank-empty">Профайлаа харахын тулд <Link href="/login">нэвтэрнэ үү</Link>.</p></section> : <>
      <div className="bank-page-grid two"><section className="bank-content-card"><h2 className="rail-heading">Хэрэглэгчийн мэдээлэл</h2><dl className="profile-details"><div><dt>И-мэйл</dt><dd>{user.email}</dd></div><div><dt>Харилцагчийн дугаар</dt><dd>{user.account_id}</dd></div><div><dt>Дансны дугаар</dt><dd>{account?.account_number ?? "Данс олдсонгүй"}</dd></div><div><dt>Үлдэгдэл</dt><dd>{account ? `${Number(account.balance).toLocaleString("mn-MN")} ₮` : "—"}</dd></div></dl><button className="lookup-button" onClick={logout}>Системээс гарах</button></section>
      <section className="bank-content-card"><h2 className="rail-heading">Нэрээ шинэчлэх</h2><form className="bank-form" onSubmit={saveProfile}><label>Нэр<input value={firstname} onChange={(event) => setFirstname(event.target.value)} required /></label><label>Овог<input value={lastname} onChange={(event) => setLastname(event.target.value)} required /></label><button className="bank-primary-button" type="submit" disabled={busy}>Өөрчлөлт хадгалах</button></form></section></div>
      <section className="bank-content-card"><h2 className="rail-heading"><ShieldCheck size={15} /> Нууц үг солих</h2><form className="bank-form password-form" onSubmit={changePassword}><label>Одоогийн нууц үг<input type="password" value={oldPassword} onChange={(event) => setOldPassword(event.target.value)} required autoComplete="current-password" /></label><label>Шинэ нууц үг<input type="password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} minLength={8} required autoComplete="new-password" /></label><button className="bank-primary-button" type="submit" disabled={busy}>Нууц үг шинэчлэх</button></form></section>
      {message && <p className={`bank-form-message${isError ? " error" : ""}`} role={isError ? "alert" : "status"}>{message}</p>}
    </>}
  </BankPageFrame>;
}

export function QRDashboard() {
  const { user, account } = useBankSession();
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [image, setImage] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const createQR = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user || !account?.account_token) { setMessage("Нэвтэрч дансны мэдээллээ ачаална уу."); return; }
    setBusy(true); setMessage("");
    try {
      const response = await bankPost<Array<{ qr_image: string }>>("qr", {
        action: "createQR", account_id: user.account_id, account_token: account.account_token, amount, description,
      });
      setImage(response.data?.[0]?.qr_image ?? "");
      if (!response.data?.[0]?.qr_image) setMessage("QR зураг үүссэнгүй.");
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : "QR үүсгэж чадсангүй."); }
    finally { setBusy(false); }
  };
  return <BankPageFrame><PageHeading icon={<QrCode size={17} />} title="QR нэхэмжлэх" subtitle="Дүн, тайлбараа оруулж өөрийн дансанд төлбөрийн QR үүсгэнэ." />
    {!user ? <section className="bank-content-card"><p className="bank-empty">QR үүсгэхийн тулд <Link href="/login">нэвтэрнэ үү</Link>.</p></section> : <section className="bank-content-card qr-page-card">
      <form className="bank-form" onSubmit={createQR}><label>Дүн (₮)<input type="number" min="0.01" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} required /></label><label>Тайлбар<input maxLength={240} value={description} onChange={(event) => setDescription(event.target.value)} /></label><button className="bank-primary-button" type="submit" disabled={busy}>{busy ? "Үүсгэж байна…" : "QR үүсгэх"}</button></form>
      {message && <p className="api-error" role="alert">{message}</p>}{image && <div className="qr-preview"><Image src={`data:image/png;base64,${image}`} alt="Төлбөр хүлээн авах QR код" width={240} height={240} unoptimized /><p>{account?.account_number} данс · {Number(amount).toLocaleString("mn-MN")} ₮</p></div>}
    </section>}
  </BankPageFrame>;
}

type SupportItem = { id: number; subject: string; message: string; status: string; created_at: string };

export function SupportDashboard() {
  const { user } = useBankSession();
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [rows, setRows] = useState<SupportItem[]>([]);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!user) return;
    void bankPost<SupportItem[]>("support", { action: "list", account_id: user.account_id })
      .then((response) => setRows(response.data ?? []))
      .catch((reason: unknown) => setNotice(reason instanceof Error ? reason.message : "Хүсэлтүүдийг ачаалж чадсангүй."));
  }, [user]);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user) return;
    setBusy(true); setNotice("");
    try {
      const response = await bankPost<SupportItem[]>("support", { action: "create", account_id: user.account_id, subject, message });
      setRows((current) => [...(response.data ?? []), ...current]);
      setSubject(""); setMessage(""); setNotice("Тусламжийн хүсэлтийг бүртгэлээ.");
    } catch (reason) { setNotice(reason instanceof Error ? reason.message : "Хүсэлт илгээж чадсангүй."); }
    finally { setBusy(false); }
  };
  return <BankPageFrame><PageHeading icon={<LifeBuoy size={17} />} title="Тусламжийн төв" subtitle="Асуудлаа илгээж, өмнөх хүсэлтүүдийн төлөвийг хараарай." />
    {!user ? <section className="bank-content-card"><p className="bank-empty">Тусламж хүсэхийн тулд <Link href="/login">нэвтэрнэ үү</Link>.</p></section> : <>
      <section className="bank-content-card"><form className="bank-form" onSubmit={submit}><label>Гарчиг<input maxLength={120} value={subject} onChange={(event) => setSubject(event.target.value)} required /></label><label>Дэлгэрэнгүй<textarea className="support-message-input" maxLength={3000} rows={5} value={message} onChange={(event) => setMessage(event.target.value)} required /></label><button className="bank-primary-button" type="submit" disabled={busy}>{busy ? "Илгээж байна…" : "Хүсэлт илгээх"}</button></form>{notice && <p className="bank-form-message" role="status">{notice}</p>}</section>
      <section className="bank-content-card support-history"><h2 className="rail-heading">Өмнөх хүсэлтүүд</h2>{rows.length ? rows.map((row) => <article className="support-history-item" key={row.id}><div><b>{row.subject}</b><small>{new Date(row.created_at).toLocaleString("mn-MN")}</small></div><span>{row.status === "open" ? "Хүлээн авсан" : row.status}</span><p>{row.message}</p></article>) : <p className="bank-empty">Одоогоор хүсэлт бүртгэгдээгүй.</p>}</section>
    </>}
  </BankPageFrame>;
}
