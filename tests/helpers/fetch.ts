export interface SentRequest {
  url: string;
  method: string;
  headers: Headers;
  body: string;
}

export type Answer = (signal: AbortSignal) => Response | Promise<Response>;

export function fakeFetch(...answers: Answer[]): { fetch: typeof fetch; sent: SentRequest[] } {
  const sent: SentRequest[] = [];
  const fetch = async (input: string | URL | Request, init: RequestInit = {}) => {
    sent.push({
      url: String(input),
      method: init.method ?? "GET",
      headers: new Headers(init.headers),
      body: String(init.body),
    });
    const answer = answers[sent.length - 1];
    if (!answer || !init.signal) {
      throw new Error(`request ${sent.length} has no answer or no signal`);
    }
    return answer(init.signal);
  };
  return { fetch, sent };
}

export function json(status: number, body: unknown, headers: Record<string, string> = {}): Answer {
  return () =>
    new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json", ...headers },
    });
}

export function problem(
  status: number,
  code: string,
  headers: Record<string, string> = {},
  detail?: string,
): Answer {
  return () =>
    new Response(
      JSON.stringify({ type: "about:blank", title: `title ${status}`, status, code, detail }),
      {
        status,
        headers: { "Content-Type": "application/problem+json", ...headers },
      },
    );
}

export const hang: Answer = (signal) =>
  new Promise((_resolve, reject) => {
    signal.addEventListener("abort", () => reject(signal.reason), { once: true });
  });

export const refused: Answer = () => {
  const cause = Object.assign(new Error("connect ECONNREFUSED 127.0.0.1:443"), {
    code: "ECONNREFUSED",
  });
  throw new TypeError("fetch failed", { cause });
};

export async function settle(): Promise<void> {
  for (let i = 0; i < 5; i++) {
    await new Promise((resolve) => setImmediate(resolve));
  }
}
