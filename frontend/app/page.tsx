"use client";

import { useEffect, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_BASE_URL ?? "";

type Conversation = {
  id: number;
  channel: string;
  status: string;
  subject?: string;
  created_at: string;
  updated_at: string;
};

type Customer = {
  id: number;
  external_id: string;
  name: string;
  email?: string;
  phone?: string;
  lifetime_value: number;
  churn_risk: number;
};

type Insight = {
  intent: string;
  sentiment: string;
  emotion: string;
  urgency_score: number;
  churn_risk: number;
  confidence: number;
  next_best_action: { actions: string[]; mode: string; reason: string };
  sources: { id: string; metadata: Record<string, unknown> }[];
};

type Detail = {
  conversation: Conversation;
  customer: Customer;
  messages: { id: number; sender_type: string; text: string; created_at: string }[];
  insight?: Insight;
};

export default function Home() {
  const [token, setToken] = useState("");
  const [email, setEmail] = useState("admin@example.com");
  const [password, setPassword] = useState("");
  const [loggedIn, setLoggedIn] = useState(false);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selected, setSelected] = useState<Detail | null>(null);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function login() {
    const res = await fetch(`${API}/api/auth/login`, {
      method: "POST",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify({email, password})
    });
    if (!res.ok) return alert("Login failed");
    const data = await res.json();
    setToken(data.access_token);
    setLoggedIn(true);
  }

  async function loadConversations() {
    const res = await fetch(`${API}/api/conversations`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (res.ok) setConversations(await res.json());
  }

  async function loadDetail(id: number) {
    const res = await fetch(`${API}/api/conversations/${id}`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (res.ok) setSelected(await res.json());
  }

  useEffect(() => {
    if (loggedIn) loadConversations();
  }, [loggedIn]);

  async function sendMessage() {
    if (!message.trim()) return;
    setLoading(true);
    const res = await fetch(`${API}/api/messages`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({
        customer_external_id: "CUST-10293",
        customer_name: "Rahul Sharma",
        customer_email: "rahul@example.com",
        channel: "webchat",
        text: message
      })
    });
    setLoading(false);
    if (!res.ok) return alert("Message failed");
    const data = await res.json();
    setMessage("");
    await loadConversations();
    await loadDetail(data.conversation_id);
  }

  if (!loggedIn) {
    return (
      <main className="min-h-screen flex items-center justify-center p-6">
        <div className="card w-full max-w-md">
          <h1 className="text-3xl font-bold mb-2">NEXA CX</h1>
          <p className="text-gray-500 mb-6">AI Customer Experience Operating System</p>
          <label className="text-sm font-semibold">Email</label>
          <input className="mb-3 mt-1" value={email} onChange={e => setEmail(e.target.value)} />
          <label className="text-sm font-semibold">Password</label>
          <input className="mb-4 mt-1" type="password" value={password} onChange={e => setPassword(e.target.value)} />
          <button className="btn w-full" onClick={login}>Sign in</button>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen p-5">
      <header className="flex items-center justify-between mb-5">
        <div>
          <h1 className="text-2xl font-bold">NEXA CX</h1>
          <p className="text-sm text-gray-500">Unified AI customer journey workspace</p>
        </div>
        <span className="badge">Agent: Priya</span>
      </header>

      <section className="grid grid-cols-1 xl:grid-cols-[250px_1fr_360px] gap-4">
        <aside className="card">
          <h2 className="font-bold mb-4">Conversations</h2>
          <div className="space-y-2">
            {conversations.map(c => (
              <button
                key={c.id}
                onClick={() => loadDetail(c.id)}
                className="w-full text-left p-3 rounded-lg border hover:bg-gray-50"
              >
                <div className="font-semibold">#{c.id} · {c.channel}</div>
                <div className="text-xs text-gray-500">{c.subject || "Customer support"}</div>
              </button>
            ))}
            {conversations.length === 0 && <p className="text-sm text-gray-500">No conversations yet.</p>}
          </div>
        </aside>

        <section className="card min-h-[650px] flex flex-col">
          {selected ? (
            <>
              <div className="border-b pb-3 mb-3">
                <h2 className="font-bold">{selected.customer.name}</h2>
                <p className="text-sm text-gray-500">
                  {selected.customer.email || "No email"} · LTV ₹{selected.customer.lifetime_value.toLocaleString()}
                </p>
              </div>
              <div className="flex-1 space-y-3 overflow-auto">
                {selected.messages.map(m => (
                  <div key={m.id} className={`p-3 rounded-xl max-w-[85%] ${m.sender_type === "customer" ? "bg-gray-100" : "bg-indigo-50 ml-auto"}`}>
                    <div className="text-xs font-bold mb-1">{m.sender_type.toUpperCase()}</div>
                    <div>{m.text}</div>
                  </div>
                ))}
              </div>

            </>
          ) : (
            <div className="m-auto text-center text-gray-500">
              <div className="text-5xl mb-3">◎</div>
              <p>Select a conversation to view the unified timeline.</p>
            </div>
          )}
          <div className="mt-4">
            <textarea rows={3} placeholder="Send a customer message to test NEXA..." value={message} onChange={e => setMessage(e.target.value)} />
            <div className="flex gap-2 mt-2">
              <button className="btn" disabled={loading} onClick={sendMessage}>{loading ? "Processing..." : "Send & Analyze"}</button>
              <button className="btn secondary" onClick={() => setMessage("")}>Clear</button>
            </div>
          </div>
        </section>

        <aside className="space-y-4">
          <div className="card">
            <h2 className="font-bold mb-4">AI Insights</h2>
            {selected?.insight ? (
              <div className="space-y-3">
                <Metric label="Intent" value={selected.insight.intent} />
                <Metric label="Sentiment" value={selected.insight.sentiment} />
                <Metric label="Emotion" value={selected.insight.emotion} />
                <Metric label="Urgency" value={`${selected.insight.urgency_score}/100`} />
                <Metric label="Churn risk" value={`${selected.insight.churn_risk}%`} />
                <Metric label="Confidence" value={`${Math.round(selected.insight.confidence * 100)}%`} />
              </div>
            ) : <p className="text-sm text-gray-500">No AI insight yet.</p>}
          </div>

          <div className="card">
            <h2 className="font-bold mb-3">Next Best Action</h2>
            {selected?.insight ? (
              <>
                <ul className="list-disc pl-5 text-sm space-y-2">
                  {selected.insight.next_best_action.actions.map(a => <li key={a}>{a}</li>)}
                </ul>
                <div className="mt-4 badge">{selected.insight.next_best_action.mode}</div>
                <p className="text-xs text-gray-500 mt-3">{selected.insight.next_best_action.reason}</p>
              </>
            ) : <p className="text-sm text-gray-500">Select a conversation.</p>}
          </div>

          <div className="card">
            <h2 className="font-bold mb-3">Safety</h2>
            <div className="text-sm space-y-2">
              <p>✓ PII masking</p>
              <p>✓ Confidence gate</p>
              <p>✓ Policy-controlled actions</p>
              <p>✓ Human escalation path</p>
              <p>✓ Audit event generated</p>
            </div>
          </div>
        </aside>
      </section>
    </main>
  );
}

function Metric({label, value}: {label: string, value: string}) {
  return (
    <div className="flex justify-between gap-3 border-b pb-2">
      <span className="text-sm text-gray-500">{label}</span>
      <span className="text-sm font-bold text-right">{value}</span>
    </div>
  );
}
