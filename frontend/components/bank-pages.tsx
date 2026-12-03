"use client";

import Link from "next/link";
import Image from "next/image";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ArrowDown, ArrowUp, Camera, CheckCircle2, FileText, KeyRound, LogOut, Mail, RefreshCw, UserRound, WalletCards, QrCode, LifeBuoy } from "lucide-react";
import jsQR from "jsqr";
import { bankPost, passwordDigest, type BankTransaction } from "@/lib/bank-api";
import { BankPageFrame } from "@/components/banking";
import { useBankSession } from "@/components/bank-session";

function isIncomeTransaction(transactionType: string | null | undefined) {
  return /income|credit|opening_balance|deposit|transfer_in|qr_payment_in/i.test(transactionType ?? "");
}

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
    const income = isIncomeTransaction(row.transaction_type);
    return matchesQuery && (kind === "all" || (kind === "income" ? income : !income));
  }), [currentRows, query, kind]);

  return <BankPageFrame><PageHeading icon={<FileText size={17} />} title="Дансны хуулга" subtitle="Гүйлгээний мэдээллийг банкны API-аас ачаална." />
    {!user && !sessionLoading && <section className="bank-content-card"><p className="bank-empty">Хуулга харахын тулд <Link href="/login">нэвтэрнэ үү</Link>.</p></section>}
    {user && !account && !sessionLoading && <section className="bank-content-card"><p className="bank-empty">Таны дансны мэдээлэл олдсонгүй.</p></section>}
    {user && account && <section className="bank-content-card">
      <div className="bank-filter-row"><input aria-label="Гүйлгээ хайх" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Гүйлгээний утгаар хайх" /><select aria-label="Гүйлгээний төрөл" value={kind} onChange={(event) => setKind(event.target.value)}><option value="all">Бүх гүйлгээ</option><option value="income">Орлого</option><option value="expense">Зарлага</option></select><button className="lookup-button" onClick={() => { setBusy(true); setError(""); setReload((value) => value + 1); }} disabled={busy}><RefreshCw size={13} /> {busy ? "Ачаалж байна" : "Шинэчлэх"}</button></div>
      {error && <p className="api-error" role="alert">{error}</p>}
      {busy ? <p className="bank-empty">Гүйлгээний хуулгыг ачаалж байна…</p> : filteredRows.length === 0 ? <p className="bank-empty">{currentRows.length ? "Хайлтад тохирох гүйлгээ алга." : "Энэ дансанд гүйлгээний мэдээлэл алга."}</p> : <table className="bank-page-table"><thead><tr><th>Огноо</th><th>Тайлбар</th><th>Төлөв</th><th>Дүн</th><th>Үлдэгдэл</th></tr></thead><tbody>{filteredRows.map((row) => { const income = isIncomeTransaction(row.transaction_type); return <tr key={row.transaction_id}><td>{row.created_at ?? "—"}</td><td>{row.description || row.transaction_type || "Гүйлгээ"}<small className="table-subline">Данс · {row.default_account_id}</small></td><td>{row.status || "—"}</td><td className={income ? "amount-income" : "amount-expense"}>{income ? <ArrowDown size={12} /> : <ArrowUp size={12} />}{Number(row.amount).toLocaleString("mn-MN")} {row.currency}</td><td>{Number(row.balance).toLocaleString("mn-MN")} ₮</td></tr>; })}</tbody></table>}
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

  const fullName = `${firstname} ${lastname}`.trim() || "Хэрэглэгч";
  const initials = `${firstname.slice(0, 1)}${lastname.slice(0, 1)}`.toUpperCase() || "B3";
  return <BankPageFrame><PageHeading icon={<UserRound size={17} />} title="Миний профайл" subtitle="Хувийн мэдээлэл, дансны мэдээлэл болон хамгаалалтын тохиргоогоо нэг дор удирдана." />
    {!user ? <section className="bank-content-card"><p className="bank-empty">Профайлаа харахын тулд <Link href="/login">нэвтэрнэ үү</Link>.</p></section> : <>
      <section className="profile-hero"><div className="profile-avatar-large">{initials}</div><div className="profile-hero-copy"><span>Bank3 хэрэглэгч</span><h2>{fullName}</h2><p><Mail size={14} />{user.email}</p></div><div className="profile-hero-balance"><span>Дансны үлдэгдэл</span><strong>{account ? `${Number(account.balance).toLocaleString("mn-MN")} ₮` : "—"}</strong></div></section>
      <div className="profile-layout">
        <section className="bank-content-card profile-panel"><header className="profile-section-heading"><span className="profile-section-icon"><WalletCards size={17} /></span><span><h2>Дансны мэдээлэл</h2><small>Таны бүртгэлтэй мэдээлэл</small></span></header><dl className="profile-details"><div><dt>И-мэйл</dt><dd>{user.email}</dd></div><div><dt>Харилцагчийн дугаар</dt><dd>#{user.account_id}</dd></div><div><dt>Дансны дугаар</dt><dd>{account?.account_number ?? "Данс олдсонгүй"}</dd></div><div><dt>Валют</dt><dd>{account?.currency ?? "MNT"}</dd></div></dl><button className="profile-logout" onClick={logout}><LogOut size={15} />Системээс гарах</button></section>
        <section className="bank-content-card profile-panel"><header className="profile-section-heading"><span className="profile-section-icon"><UserRound size={17} /></span><span><h2>Нэрээ шинэчлэх</h2><small>Профайл дээр харагдах нэрээ өөрчилнө</small></span></header><form className="bank-form" onSubmit={saveProfile}><label>Нэр<input value={firstname} onChange={(event) => setFirstname(event.target.value)} required autoComplete="given-name" /></label><label>Овог<input value={lastname} onChange={(event) => setLastname(event.target.value)} required autoComplete="family-name" /></label><button className="bank-primary-button" type="submit" disabled={busy}>{busy ? "Хадгалж байна…" : "Өөрчлөлт хадгалах"}</button></form></section>
        <section className="bank-content-card profile-panel profile-security-panel"><header className="profile-section-heading"><span className="profile-section-icon secure"><KeyRound size={17} /></span><span><h2>Нууц үг солих</h2><small>Бүртгэлээ хамгаалахын тулд нууц үгээ шинэчлээрэй</small></span></header><form className="bank-form password-form" onSubmit={changePassword}><label>Одоогийн нууц үг<input type="password" value={oldPassword} onChange={(event) => setOldPassword(event.target.value)} required autoComplete="current-password" /></label><label>Шинэ нууц үг<input type="password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} minLength={8} required autoComplete="new-password" /></label><button className="bank-primary-button" type="submit" disabled={busy}>{busy ? "Шинэчилж байна…" : "Нууц үг шинэчлэх"}</button></form></section>
        {message && <p className={`bank-form-message profile-message${isError ? " error" : ""}`} role={isError ? "alert" : "status"}>{message}</p>}
      </div>
    </>}
  </BankPageFrame>;
}

type QRInvoice = { qr_id: number; amount: string; description: string; account_number: string; recipient_name: string; currency: string; is_paid: boolean };
function qrInvoiceId(value: string) {
  const match = value.trim().match(/(?:bank3:\/\/pay\/|[?&]qr_id=)(\d+)/i);
  return match ? Number(match[1]) : null;
}

export function QRDashboard({ qpayOnly = false }: { qpayOnly?: boolean }) {
  const { user, account, refreshAccount } = useBankSession();
  const [mode, setMode] = useState<"create" | "pay">(qpayOnly ? "pay" : "create");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [image, setImage] = useState("");
  const [createdQR, setCreatedQR] = useState<{ id: number; qrText: string } | null>(null);
  const [qrValue, setQrValue] = useState("");
  const [invoice, setInvoice] = useState<QRInvoice | null>(null);
  const [paymentSuccess, setPaymentSuccess] = useState<QRInvoice | null>(null);
  const [qpayPayload, setQpayPayload] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [scanning, setScanning] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const scanStreamRef = useRef<MediaStream | null>(null);
  const createQR = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user || !account?.account_token) { setMessage("Нэвтэрч дансны мэдээллээ ачаална уу."); return; }
    setBusy(true); setMessage("");
    try {
      const response = await bankPost<Array<{ qr_id: number; qrtext: string; qr_image: string }>>("qr", {
        action: "createQR", account_id: user.account_id, account_token: account.account_token, amount, description,
      });
      setImage(response.data?.[0]?.qr_image ?? "");
      setCreatedQR(response.data?.[0] ? { id: response.data[0].qr_id, qrText: response.data[0].qrtext } : null);
      if (!response.data?.[0]?.qr_image) setMessage("QR зураг үүссэнгүй.");
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : "QR үүсгэж чадсангүй."); }
    finally { setBusy(false); }
  };
  const inspectInvoice = useCallback(async (rawValue: string) => {
    if (!user) { setMessage("QR төлбөр хийхийн тулд эхлээд нэвтэрнэ үү."); return; }
    const qrId = qrInvoiceId(rawValue);
    if (!qrId) { setMessage("Bank3 QR нэхэмжлэл олдсонгүй. QR кодоо шалгана уу."); return; }
    setBusy(true); setMessage(""); setInvoice(null);
    try {
      const response = await bankPost<QRInvoice[]>("qr", { action: "getQRDetails", account_id: user.account_id, qr_id: qrId });
      const found = response.data?.[0];
      if (!found) throw new Error("QR нэхэмжлэлийн мэдээлэл олдсонгүй.");
      setInvoice(found); setQrValue(rawValue); setMode("pay");
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : "QR нэхэмжлэл шалгаж чадсангүй."); }
    finally { setBusy(false); }
  }, [user]);
  const processScannedQR = useCallback(async (rawValue: string) => {
    setQrValue(rawValue);
    if (qrInvoiceId(rawValue)) {
      setQpayPayload("");
      await inspectInvoice(rawValue);
    } else {
      setInvoice(null);
      setQpayPayload(rawValue);
      setMessage("QPay QR-ийн мэдээллийг уншлаа.");
    }
  }, [inspectInvoice]);
  const scanAttachedQR = useCallback(async (file?: File) => {
    if (!file) return;
    setBusy(true); setMessage("");
    const imageUrl = URL.createObjectURL(file);
    try {
      const image = new window.Image();
      await new Promise<void>((resolve, reject) => {
        image.onload = () => resolve();
        image.onerror = () => reject(new Error("Зургийг нээж чадсангүй."));
        image.src = imageUrl;
      });
      const canvas = document.createElement("canvas");
      canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) throw new Error("Зургийг уншиж чадсангүй.");
      context.drawImage(image, 0, 0);
      const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
      const result = jsQR(pixels.data, pixels.width, pixels.height, { inversionAttempts: "attemptBoth" });
      if (!result?.data) throw new Error("Зурагт QR код олдсонгүй.");
      await processScannedQR(result.data);
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : "Хавсаргасан зургаас QR уншиж чадсангүй."); }
    finally { URL.revokeObjectURL(imageUrl); setBusy(false); }
  }, [processScannedQR]);
  useEffect(() => {
    if (!scanning) return;
    let active = true;
    let timer: number | undefined;
    let detecting = false;
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d", { willReadFrequently: true });
    const stop = () => {
      if (timer !== undefined) window.clearInterval(timer);
      scanStreamRef.current?.getTracks().forEach((track) => track.stop());
      scanStreamRef.current = null;
      if (videoRef.current) videoRef.current.srcObject = null;
      setScanning(false);
    };
    const start = async () => {
      if (!navigator.mediaDevices?.getUserMedia || !context) {
        setMessage("Камер нээгдэхгүй байна. QR кодын зургийг хавсаргах эсвэл холбоосыг гараар оруулна уу.");
        stop(); return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
        if (!active) { stream.getTracks().forEach((track) => track.stop()); return; }
        scanStreamRef.current = stream;
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play();
        timer = window.setInterval(async () => {
          if (detecting || !videoRef.current || videoRef.current.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return;
          detecting = true;
          try {
            canvas.width = videoRef.current.videoWidth; canvas.height = videoRef.current.videoHeight;
            if (!canvas.width || !canvas.height) return;
            context.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
            const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
            const result = jsQR(pixels.data, pixels.width, pixels.height, { inversionAttempts: "attemptBoth" });
            if (result?.data) { stop(); void processScannedQR(result.data); }
          } catch { /* Continue scanning while the camera adjusts. */ }
          finally { detecting = false; }
        }, 350);
      } catch {
        setMessage("Камер нээж чадсангүй. Хөтчийн камерын эрхийг зөвшөөрөх эсвэл QR холбоосыг гараар оруулна уу.");
        stop();
      }
    };
    void start();
    return () => { active = false; if (timer !== undefined) window.clearInterval(timer); scanStreamRef.current?.getTracks().forEach((track) => track.stop()); scanStreamRef.current = null; };
  }, [scanning, processScannedQR]);
  const payInvoice = async () => {
    if (!user || !account || !invoice) return;
    setBusy(true); setMessage("");
    try {
      await bankPost("qr", { action: "payQR", account_id: user.account_id, account_number: account.account_number, qr_id: invoice.qr_id });
      void refreshAccount().catch(() => undefined);
      setInvoice({ ...invoice, is_paid: true });
      setPaymentSuccess(invoice);
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : "Төлбөр хийхэд алдаа гарлаа."); }
    finally { setBusy(false); }
  };
  return <BankPageFrame><PageHeading icon={<QrCode size={17} />} title={qpayOnly ? "QPay төлбөр" : "QR төлбөр"} subtitle={qpayOnly ? "QPay QR уншуулах эсвэл QR зургийг хавсаргаж төлбөрийн мэдээллийг харна." : "Нэхэмжлэлийн QR үүсгэх эсвэл QR уншуулж төлбөрөө төлнө."} />
    {!user ? <section className="bank-content-card"><p className="bank-empty">QR төлбөр хийхийн тулд <Link href="/login">нэвтэрнэ үү</Link>.</p></section> : <section className="bank-content-card qr-page-card">
      {!qpayOnly && <div className="qr-mode-tabs"><button className={mode === "create" ? "active" : ""} onClick={() => { setMode("create"); setMessage(""); }}>Нэхэмжлэл үүсгэх</button><button className={mode === "pay" ? "active" : ""} onClick={() => { setMode("pay"); setMessage(""); }}>QR төлбөр хийх</button></div>}
      {mode === "create" ? <><form className="bank-form" onSubmit={createQR}><label>Дүн (₮)<input type="number" min="0.01" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} required /></label><label>Тайлбар<input maxLength={240} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Төлбөрийн утга" /></label><button className="bank-primary-button" type="submit" disabled={busy}>{busy ? "Үүсгэж байна…" : "Нэхэмжлэхийн QR үүсгэх"}</button></form>
        {image && <div className="qr-preview"><Image src={`data:image/png;base64,${image}`} alt="Bank3 төлбөрийн нэхэмжлэлийн QR код" width={240} height={240} unoptimized /><p>{createdQR ? `Нэхэмжлэл #${createdQR.id} · ` : ""}{account?.account_number} данс · {Number(amount).toLocaleString("mn-MN")} ₮</p><small>Bank3 аппын QR төлбөр хэсгээс уншуулж төлнө.</small>{createdQR && <code>{createdQR.qrText}</code>}</div>}</>
        : <div className="qr-pay-panel"><button className="lookup-button" onClick={() => { setMessage(""); setScanning(true); }} disabled={scanning || busy}><Camera size={15} />{scanning ? "Камер ажиллаж байна…" : "Камераар QR уншуулах"}</button>{scanning && <video className="qr-camera" ref={videoRef} autoPlay muted playsInline />}
          <section className="qpay-attach-card"><div><strong>QPay QR уншуулах</strong><small>QR кодын зургийг хавсаргаж мэдээллийг уншуулна.</small></div><label className="qpay-image-upload">Зураг хавсаргах<input type="file" accept="image/*" onChange={(event) => { const file = event.currentTarget.files?.[0]; event.currentTarget.value = ""; void scanAttachedQR(file); }} disabled={busy} /></label>{qpayPayload && <pre className="qpay-payload">{qpayPayload}</pre>}</section>
          <label className="qr-code-input">QR холбоос<input value={qrValue} onChange={(event) => setQrValue(event.target.value)} placeholder="bank3://pay/нэхэмжлэлийн-дугаар" /></label><button className="lookup-button" onClick={() => void inspectInvoice(qrValue)} disabled={busy || !qrValue.trim()}>{busy ? "Шалгаж байна…" : "Нэхэмжлэлийн мэдээлэл харах"}</button>
          {invoice && <article className="qr-invoice-card"><span>Төлбөр хүлээн авагч</span><strong>{invoice.recipient_name}</strong><small>Данс · {invoice.account_number}</small>{invoice.description && <p>{invoice.description}</p>}<b className="qr-invoice-amount">{Number(invoice.amount).toLocaleString("mn-MN")} {invoice.currency}</b><button className="bank-primary-button" onClick={() => void payInvoice()} disabled={busy || invoice.is_paid || !account || String(account.account_number) === invoice.account_number}>{invoice.is_paid ? "Төлөгдсөн" : busy ? "Төлж байна…" : "Төлбөр төлөх"}</button>{account && String(account.account_number) === invoice.account_number && <small>Өөрийн үүсгэсэн нэхэмжлэлд төлбөр хийх боломжгүй.</small>}</article>}</div>}
      {message && <p className={message.includes("амжилттай") ? "bank-form-message" : "api-error"} role={message.includes("амжилттай") ? "status" : "alert"}>{message}</p>}
    </section>}
    {paymentSuccess && <div className="transfer-success-backdrop"><section className="transfer-success-dialog" role="dialog" aria-modal="true" aria-labelledby="qr-payment-success-title"><span className="transfer-success-icon"><CheckCircle2 size={25} /></span><h2 id="qr-payment-success-title">Нэхэмжлэл амжилттай төлөгдлөө</h2><p>QR нэхэмжлэлийн төлбөр амжилттай хийгдлээ.</p><dl><div><dt>Хүлээн авагч</dt><dd>{paymentSuccess.recipient_name}</dd></div><div><dt>Төлсөн дүн</dt><dd>{Number(paymentSuccess.amount).toLocaleString("mn-MN")} {paymentSuccess.currency}</dd></div><div><dt>Нэхэмжлэлийн дугаар</dt><dd>#{paymentSuccess.qr_id}</dd></div></dl><button onClick={() => setPaymentSuccess(null)}>Хаах</button></section></div>}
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
