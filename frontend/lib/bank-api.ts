export type ApiEnvelope<T> = {
  resultCode: number;
  resultMessage: string;
  data: T;
  action?: string;
};

export class BankApiError extends Error {
  constructor(message: string, readonly resultCode?: number) {
    super(message);
    this.name = "BankApiError";
  }
}

export async function bankPost<T>(path: string, payload: object): Promise<ApiEnvelope<T>> {
  let response: Response;
  try {
    const token = typeof window === "undefined" ? null : sessionStorage.getItem("bank3-session");
    response = await fetch(`/api/${path.replace(/^\/+|\/+$/g, "")}/`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(payload),
      cache: "no-store",
    });
  } catch {
    throw new BankApiError("Банкны сервертэй холбогдож чадсангүй. Серверийн хаяг болон ажиллаж буй эсэхийг шалгана уу.");
  }

  let envelope: ApiEnvelope<T>;
  try {
    envelope = (await response.json()) as ApiEnvelope<T>;
  } catch {
    throw new BankApiError(`Сервер JSON хариу буцаасангүй (HTTP ${response.status}).`);
  }

  if (!response.ok || envelope.resultCode !== 200) {
    const detail = Array.isArray(envelope.data)
      ? (envelope.data[0] as { error?: string; message?: string; msg?: string } | undefined)
      : undefined;
    throw new BankApiError(detail?.error ?? detail?.message ?? detail?.msg ?? envelope.resultMessage ?? `HTTP ${response.status}`, envelope.resultCode);
  }

  return envelope;
}

export async function passwordDigest(password: string): Promise<string> {
  const bytes = new TextEncoder().encode(password);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export type BankUser = {
  account_id: number;
  email: string;
  firstname: string;
  lastname: string;
  status?: string;
  created_at?: string | null;
  session_token?: string;
};

export type BankAccount = {
  account_id: number;
  account_number: string | number;
  balance: number | string;
  currency?: string;
  account_token?: string;
};

export type BankTransaction = {
  transaction_id: number | string;
  account_id: number;
  default_account_id: string | number;
  secondary_account_id: string | number | null;
  amount: number | string;
  currency: string;
  transaction_type: string;
  status: string;
  description: string;
  balance: number | string;
  created_at: string | null;
};
