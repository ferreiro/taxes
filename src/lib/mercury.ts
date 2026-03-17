const MERCURY_BASE_URL = "https://api.mercury.com/api/v1";

function getHeaders() {
  return {
    Authorization: `Bearer ${process.env.MERCURY_API_TOKEN}`,
    Accept: "application/json",
  };
}

export interface MercuryAccount {
  id: string;
  name: string;
  status: string;
  type: string;
  currentBalance: number;
  availableBalance: number;
}

export interface MercuryTransaction {
  id: string;
  amount: number;
  status: string;
  createdAt: string;
  postedAt: string | null;
  note: string | null;
  externalMemo: string | null;
  counterpartyName: string | null;
  counterpartyNickname: string | null;
  kind: string;
}

export async function getAccounts(): Promise<MercuryAccount[]> {
  const res = await fetch(`${MERCURY_BASE_URL}/accounts`, {
    headers: getHeaders(),
  });

  if (!res.ok) {
    throw new Error(`Mercury API error: ${res.status} ${res.statusText}`);
  }

  const data = await res.json();
  return data.accounts || data;
}

export async function getTransactions(
  accountId: string,
  startDate: string,
  endDate: string
): Promise<MercuryTransaction[]> {
  const allTransactions: MercuryTransaction[] = [];
  let offset = 0;
  const limit = 500;

  while (true) {
    const params = new URLSearchParams({
      start: startDate,
      end: endDate,
      offset: offset.toString(),
      limit: limit.toString(),
    });

    const url = `${MERCURY_BASE_URL}/account/${accountId}/transactions?${params}`;
    const res = await fetch(url, { headers: getHeaders() });

    if (!res.ok) {
      const body = await res.text();
      console.error("Mercury API error body:", body);
      throw new Error(`Mercury API error: ${res.status} ${res.statusText}`);
    }

    const data = await res.json();
    const transactions = data.transactions || data;

    if (!transactions.length) break;

    allTransactions.push(...transactions);

    if (transactions.length < limit) break;
    offset += limit;
  }

  return allTransactions;
}
