"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { ArrowDownLeft, ArrowUpRight, FileText, RefreshCw, UserRound, ShieldCheck } from "lucide-react";
import { bankPost, passwordDigest, type BankTransaction } from "@/lib/bank-api";
import { BankPageFrame } from "@/components/banking";
import { useBankSession } from "@/components/bank-session";

function PageHeading({ icon, title, subtitle }: { icon: ReactNode; title: string; subtitle: string }) {
  return <div className="bank-page-heading"><span className="eyebrow">БАНКНЫ ҮЙЛЧИЛГЭЭ</span><h1>{icon} {title}</h1><p>{subtitle}</p></div>;
}

export function TransactionsDashboard() {
  const { user, account, loading: sessionLoading } = useBankSession();
  const [rows, setRows] = useState<BankTransaction[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState("all");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    if (!user || !account) { setRows([]); return; }
    let active = true;
    setBusy(true);
    setError("");
    void bankPost<BankTransaction[]>("number", { action: "get_account_statement", account_id: user.account_id, account_number: account.account_number })
      .then((response) => { if (active) setRows(response.data ?? []); })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "Хуулга ачаалж чадсангүй."); })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [user, account, reload]);

  const filteredRows = useMemo(() => rows.filter((row) => {
    const text = `${row.description ?? ""} ${row.transaction_id} ${row.transaction_type} ${row.status}`.toLowerCase();
    const matchesQuery = text.includes(query.toLowerCase());
    const income = /income|credit|орлого/i.test(row.transaction_type);
    return matchesQuery && (kind === "all" || (kind === "income" ? income : !income));
  }), [rows, query, kind]);

  return <BankPageFrame><PageHeading icon={<FileText size={17} />} title="Дансны хуулга" subtitle="Гүйлгээний мэдээллийг банкны API-аас ачаална." />
    {!user && !sessionLoading && <section className="bank-content-card"><p className="bank-empty">Хуулга харахын тулд <Link href="/login">нэвтэрнэ үү</Link>.</p></section>}
    {user && !account && !sessionLoading && <section className="bank-content-card"><p className="bank-empty">Таны дансны мэдээлэл олдсонгүй.</p></section>}
    {user && account && <section className="bank-content-card">
      <div className="bank-filter-row"><input aria-label="Гүйлгээ хайх" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Гүйлгээний утгаар хайх" /><select aria-label="Гүйлгээний төрөл" value={kind} onChange={(event) => setKind(event.target.value)}><option value="all">Бүх гүйлгээ</option><option value="income">Орлого</option><option value="expense">Зарлага</option></select><button className="lookup-button" onClick={() => setReload((value) => value + 1)} disabled={busy}><RefreshCw size={13} /> {busy ? "Ачаалж байна" : "Шинэчлэх"}</button></div>
      {error && <p className="api-error" role="alert">{error}</p>}
      {busy ? <p className="bank-empty">Гүйлгээний хуулгыг ачаалж байна…</p> : filteredRows.length === 0 ? <p className="bank-empty">{rows.length ? "Хайлтад тохирох гүйлгээ алга." : "Энэ дансанд гүйлгээний мэдээлэл алга."}</p> : <table className="bank-page-table"><thead><tr><th>Огноо</th><th>Тайлбар</th><th>Төлөв</th><th>Дүн</th><th>Үлдэгдэл</th></tr></thead><tbody>{filteredRows.map((row) => { const income = /income|credit|орлого/i.test(row.transaction_type); return <tr key={row.transaction_id}><td>{row.created_at ?? "—"}</td><td>{row.description || row.transaction_type || "Гүйлгээ"}<small className="table-subline">Данс · {row.default_account_id}</small></td><td>{row.status || "—"}</td><td className={income ? "amount-income" : "amount-expense"}>{income ? <ArrowDownLeft size={12} /> : <ArrowUpRight size={12} />}{Number(row.amount).toLocaleString("mn-MN")} {row.currency}</td><td>{Number(row.balance).toLocaleString("mn-MN")} ₮</td></tr>; })}</tbody></table>}
    </section>}
  </BankPageFrame>;
}

export function ProfileDashboard() {
  const { user, account, setUser, logout } = useBankSession();
  const [firstname, setFirstname] = useState("");
  const [lastname, setLastname] = useState("");
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);

  useEffect(() => { setFirstname(user?.firstname ?? ""); setLastname(user?.lastname ?? ""); }, [user]);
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
