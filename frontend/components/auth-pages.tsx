"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import { BankMark } from "@/components/banking";
import { bankPost, passwordDigest } from "@/lib/bank-api";
import { useBankSession } from "@/components/bank-session";

function AuthFrame({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return <main className="bank-auth-page"><Link href="/" className="bank-auth-logo"><BankMark /> Голомт банк</Link><section className="bank-content-card"><div className="bank-page-heading"><h1>{title}</h1><p>{subtitle}</p></div>{children}</section></main>;
}

export function LoginPage() {
  const router = useRouter();
  const { login } = useBankSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setBusy(true); setError("");
    try { await login(email, password); router.replace("/"); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Нэвтэрч чадсангүй."); }
    finally { setBusy(false); }
  };
  return <AuthFrame title="Интернэт банканд нэвтрэх" subtitle="Банкны бүртгэлтэй и-мэйл, нууц үгээ оруулна уу."><form className="bank-form" onSubmit={submit}><label>И-мэйл<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required autoComplete="email" /></label><label>Нууц үг<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} required autoComplete="current-password" /></label>{error && <p className="bank-form-message error" role="alert">{error}</p>}<button className="bank-primary-button" type="submit" disabled={busy}>{busy ? "Нэвтэрч байна…" : "Нэвтрэх"}</button></form><div className="bank-auth-links"><Link href="/register">Шинэ хэрэглэгч бүртгүүлэх</Link><Link href="/forgot-password">Нууц үг сэргээх</Link></div></AuthFrame>;
}

export function RegisterPage() {
  const router = useRouter();
  const { login } = useBankSession();
  const [firstname, setFirstname] = useState("");
  const [lastname, setLastname] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setError("");
    if (password !== confirm) { setError("Нууц үг хоорондоо таарахгүй байна."); return; }
    setBusy(true);
    try {
      const passwordhash = await passwordDigest(password);
      await bankPost("register", { action: "register", email: email.trim().toLowerCase(), firstname: firstname.trim(), lastname: lastname.trim(), passwordhash });
      await login(email, password);
      router.replace("/");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Бүртгэл үүсгэж чадсангүй."); }
    finally { setBusy(false); }
  };
  return <AuthFrame title="Шинэ бүртгэл" subtitle="Мэдээллээ оруулж банкны хэрэглэгчийн бүртгэл үүсгэнэ үү."><form className="bank-form" onSubmit={submit}><label>Нэр<input value={firstname} onChange={(event) => setFirstname(event.target.value)} required /></label><label>Овог<input value={lastname} onChange={(event) => setLastname(event.target.value)} required /></label><label>И-мэйл<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required autoComplete="email" /></label><label>Нууц үг<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} minLength={8} required autoComplete="new-password" /></label><label>Нууц үг давтах<input type="password" value={confirm} onChange={(event) => setConfirm(event.target.value)} minLength={8} required autoComplete="new-password" /></label>{error && <p className="bank-form-message error" role="alert">{error}</p>}<button className="bank-primary-button" type="submit" disabled={busy}>{busy ? "Бүртгэж байна…" : "Бүртгүүлэх"}</button></form><div className="bank-auth-links"><Link href="/login">Нэвтрэх хуудас</Link></div></AuthFrame>;
}

export function ForgotPasswordPage() {
  const [step, setStep] = useState<"email" | "code" | "password">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [accountId, setAccountId] = useState<number | null>(null);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);
  const run = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setBusy(true); setMessage(""); setError(false);
    try {
      if (step === "email") {
        const response = await bankPost<Array<{ development_code?: string }>>("forgotpassword", { action: "forgotPassword", email: email.trim().toLowerCase() });
        setStep("code");
        const developmentCode = response.data?.[0]?.development_code;
        if (developmentCode) setCode(developmentCode);
        setMessage(developmentCode
          ? `Баталгаажуулах код: ${developmentCode}`
          : "Бүртгэлтэй бол баталгаажуулах код таны и-мэйлд илгээгдлээ.");
      } else if (step === "code") {
        const response = await bankPost<Array<{ account_id: number; email: string; verified: boolean }>>("verifyuser", { action: "verifyUser", reset_code: code.trim() });
        setAccountId(response.data?.[0]?.account_id ?? null);
        setStep("password");
      } else {
        if (!accountId) throw new Error("Баталгаажуулах кодыг дахин шалгана уу.");
        const new_password = await passwordDigest(password);
        await bankPost("newpassword", { action: "newPassword", account_id: accountId, reset_code: code.trim(), new_password });
        setMessage("Нууц үгийг шинэчиллээ. Нэвтрэх хуудас руу орж болно.");
        setStep("email");
      }
    } catch (reason) { setError(true); setMessage(reason instanceof Error ? reason.message : "Хүсэлтийг боловсруулж чадсангүй."); }
    finally { setBusy(false); }
  };
  const title = step === "email" ? "Нууц үг сэргээх" : step === "code" ? "Код баталгаажуулах" : "Шинэ нууц үг";
  return <AuthFrame title={title} subtitle="Бүртгэлтэй и-мэйлээ ашиглан нууц үгээ сэргээнэ үү."><form className="bank-form" onSubmit={run}>{step === "email" && <label>И-мэйл<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>}{step === "code" && <label>Баталгаажуулах код<input inputMode="numeric" value={code} onChange={(event) => setCode(event.target.value)} minLength={6} maxLength={6} required /></label>}{step === "password" && <label>Шинэ нууц үг<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} minLength={8} required autoComplete="new-password" /></label>}{message && <p className={`bank-form-message${error ? " error" : ""}`} role={error ? "alert" : "status"}>{message}</p>}<button className="bank-primary-button" type="submit" disabled={busy}>{busy ? "Хүлээнэ үү…" : step === "email" ? "Код хүсэх" : step === "code" ? "Баталгаажуулах" : "Нууц үг шинэчлэх"}</button></form><div className="bank-auth-links"><Link href="/login">Нэвтрэх хуудас</Link></div></AuthFrame>;
}
