const API_URL = process.env.NEXT_PUBLIC_API_URL || "";
const SESSION_KEY = "detech_crm_session";

type ApiOptions = RequestInit & {
  authenticated?: boolean;
};

export type AuthSession = {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
  expires_at?: number;
  token_type?: string;
  user?: Record<string, unknown> | null;
};

export function saveSession(session: AuthSession | null) {
  if (typeof window === "undefined") return;
  if (session) {
    window.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } else {
    window.localStorage.removeItem(SESSION_KEY);
  }
}

export function getSession(): AuthSession | null {
  if (typeof window === "undefined") return null;
  const stored = window.localStorage.getItem(SESSION_KEY);
  if (!stored) return null;

  try {
    return JSON.parse(stored) as AuthSession;
  } catch {
    saveSession(null);
    return null;
  }
}

export async function apiRequest<T>(path: string, options: ApiOptions = {}): Promise<T> {
  const { authenticated = false, headers, ...requestOptions } = options;
  const requestHeaders = new Headers(headers);
  requestHeaders.set("Content-Type", "application/json");

  if (authenticated) {
    const session = getSession();
    if (session?.access_token) {
      requestHeaders.set("Authorization", `Bearer ${session.access_token}`);
    }
  }

  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      ...requestOptions,
      headers: requestHeaders,
    });
  } catch (error) {
    throw new Error(
      `Unable to reach the backend at ${API_URL}. Make sure FastAPI is running on port 8000.`,
      { cause: error },
    );
  }
  const responseText = await response.text();
  let body: unknown = null;
  try {
    body = responseText ? JSON.parse(responseText) : null;
  } catch {
    body = null;
  }

  if (!response.ok) {
    if (body && typeof body === "object" && "detail" in body) {
      if (typeof body.detail === "string") {
        throw new Error(body.detail);
      }

      if (Array.isArray(body.detail)) {
        const fieldNames: Record<string, string> = {
          customer_name: "Customer name",
          customer_id: "Customer",
          contact_name: "Contact name",
          industry: "Industry",
          sector: "Sector",
          industry_code: "Industry code",
          customer_code: "Customer code",
          email: "Email",
          phone: "Phone",
          notes: "Notes",
          rfq_description: "RFQ description",
          rfq_date: "RFQ date",
          due_date: "Due date",
          valid_until: "Valid until",
          items: "Quotation items",
          tax_rate: "Tax rate",
          terms: "Terms",
          status: "Status",
          po_status: "P.O. status",
          po_amount: "P.O. amount",
          bid_security: "Bid security",
          remarks: "Remarks",
        };

        const messages = body.detail
          .map((item: unknown) => {
            if (!item || typeof item !== "object" || !("loc" in item) || !("msg" in item)) return null;
            const loc = Array.from(item.loc as unknown[]).filter((part) => part !== "body");
            const field = loc.length ? String(loc[loc.length - 1]) : "Field";
            const label = fieldNames[field] || field;
            const msg = String(item.msg);
            if (msg.startsWith("String should match pattern")) return `${label} has an invalid format.`;
            if (msg.startsWith("Input should be a valid")) return `${label} has an invalid value.`;
            if (msg.includes("at least 1 character") || msg.includes("Field required")) return `${label} is required.`;
            return `${label}: ${msg}`;
          })
          .filter(Boolean);

        throw new Error(messages.length ? messages.join(" ") : responseText || `Request failed with status ${response.status}.`);
      }
    }

    throw new Error(responseText || `Request failed with status ${response.status}.`);
  }

  return body as T;
}
