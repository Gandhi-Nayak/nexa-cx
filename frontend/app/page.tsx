"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Account, CHANNELS, SECTIONS, Workspace, type Section } from "./workspace";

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
  const [account, setAccount] = useState<{name: string; email: string; role: string} | null>(null);
  const [section, setSection] = useState<Section>("inbox");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [channelFilter, setChannelFilter] = useState("");
  const [channel, setChannel] = useState("webchat");
  const [customerId, setCustomerId] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [subject, setSubject] = useState("");
  const [note, setNote] = useState("");
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selected, setSelected] = useState<Detail | null>(null);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const request = useCallback(async <T,>(path: string, options?: RequestInit, auth = token): Promise<T> => {
    const res = await fetch(`${API}/api${path}`, {
      ...options,
      headers: {
        ...(options?.body ? { "Content-Type": "application/json" } : {}),
        ...(auth ? { Authorization: `Bearer ${auth}` } : {}),
      },
    });
    if (res.status === 401 && auth && auth === token) setToken("");
    if (!res.ok) {
      const failure = await res.json().catch(() => null);
      throw new Error(typeof failure?.detail === "string" ? failure.detail : res.status === 422 ? "Check the submitted fields." : `Request failed (${res.status}).`);
    }
    return res.json();
  }, [token]);

  async function run(action: () => Promise<void>) {
    setLoading(true);
    setError("");
    try { await action(); }
    catch (failure) { setError((failure as Error).message); }
    finally { setLoading(false); }
  }

  async function login(event: FormEvent) {
    event.preventDefault();
    await run(async () => {
      const res = await request<{ access_token: string }>("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
      const profile = await request<{name: string; email: string; role: string}>("/auth/me", undefined, res.access_token);
      setAccount(profile);
      setNotice("");
      setPassword("");
      setToken(res.access_token);
    });
  }

  function signOut() {
    setToken("");
    setAccount(null);
    setSelected(null);
    setConversations([]);
    setSection("inbox");
    startNew();
    setChannelFilter("");
    setError("");
  }

  function startNew() {
    setSelected(null);
    setCustomerId("");
    setCustomerName("");
    setCustomerEmail("");
    setCustomerPhone("");
    setSubject("");
    setMessage("");
    setNote("");
    setChannel("webchat");
  }

  async function loadDetail(id: number) {
    const data = await request<Detail>(`/conversations/${id}`);
    setSelected(data);
    setNote("");
    setCustomerId(data.customer.external_id);
    setCustomerName(data.customer.name);
    setCustomerEmail(data.customer.email ?? "");
    setCustomerPhone(data.customer.phone ?? "");
    setChannel(data.conversation.channel);
    setSubject(data.conversation.subject ?? "");
    setSection("inbox");
  }

  useEffect(() => {
    if (!token) return;
    let active = true;
    void request<Conversation[]>("/conversations").then(rows => { if (active) setConversations(rows); })
      .catch(failure => { if (active) setError(failure.message); });
    return () => { active = false; };
  }, [request, token]);

  async function sendMessage(event: FormEvent) {
    event.preventDefault();
    if (!message.trim() || !customerId.trim() || !customerName.trim()) return;
    await run(async () => {
      const data = await request<{ conversation_id: number }>("/messages", {
        method: "POST",
        body: JSON.stringify({
          customer_external_id: customerId.trim(),
          customer_name: customerName.trim(),
          customer_email: customerEmail.trim() || null,
          customer_phone: customerPhone.trim() || null,
          channel,
          subject: subject.trim() || null,
          text: message.trim(),
        }),
      });
      setMessage("");
      setConversations(await request<Conversation[]>("/conversations"));
      await loadDetail(data.conversation_id);
    });
  }

  async function changeStatus() {
    if (!selected) return;
    const { id, status } = selected.conversation;
    await run(async () => {
      await request(`/conversations/${id}`, { method: "PATCH", body: JSON.stringify({ status: status === "closed" ? "open" : "closed" }) });
      setConversations(await request<Conversation[]>("/conversations"));
      await loadDetail(id);
    });
  }

  async function saveNote(event: FormEvent) {
    event.preventDefault();
    if (!selected || !note.trim()) return;
    const id = selected.conversation.id;
    await run(async () => {
      await request(`/conversations/${id}/notes`, { method: "POST", body: JSON.stringify({ text: note.trim() }) });
      await loadDetail(id);
      setConversations(await request<Conversation[]>("/conversations"));
    });
  }

  if (!token) {
    return (
      <main className="min-h-screen flex items-center justify-center p-6">
        <form className="card w-full max-w-md" onSubmit={login}>
          <h1 className="text-3xl font-bold mb-2">NEXA CX</h1>
          <p className="text-gray-500 mb-6">AI Customer Experience Operating System</p>
          <label htmlFor="login-email" className="text-sm font-semibold">Email</label>
          <input id="login-email" type="email" autoComplete="username" required className="mb-3 mt-1" value={email} onChange={e => setEmail(e.target.value)} />
          <label htmlFor="login-password" className="text-sm font-semibold">Password</label>
          <input id="login-password" autoComplete="current-password" required className="mb-4 mt-1" type="password" value={password} onChange={e => setPassword(e.target.value)} />
          <button className="btn w-full" disabled={loading}>{loading ? "Signing in…" : "Sign in"}</button>
          {notice && <p className="text-green-800 mt-3" role="status">{notice}</p>}
          {error && <p className="text-red-700 mt-3" role="alert">{error}</p>}
        </form>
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
        <div className="flex items-center gap-2 flex-wrap">
          <span className="badge">{account?.name}</span>
          <button className="btn secondary" onClick={signOut} disabled={loading}>Sign out</button>
        </div>
      </header>

      <nav aria-label="Workspace" className="flex flex-wrap gap-2 mb-4">
        {(Object.keys(SECTIONS) as Section[]).filter(item => item !== "audit" || account?.role === "admin").map(item =>
          <button key={item} className={`btn ${section === item ? "" : "secondary"}`} aria-pressed={section === item}
            onClick={() => { setSection(item); setError(""); }}>{SECTIONS[item]}</button>)}
      </nav>
      {error && <p className="text-red-700 mb-3" role="alert">{error}</p>}
      {section === "account" ? <Account account={account} request={request} onPasswordChanged={() => {
        signOut();
        setNotice("Password updated. Sign in with your new password.");
      }} /> : section !== "inbox" ? <Workspace key={section} section={section} request={request}
        isAdmin={account?.role === "admin"} openConversation={id => void run(() => loadDetail(id))} /> :
      <section className="grid grid-cols-1 xl:grid-cols-[250px_1fr_360px] gap-4">
        <aside className="card">
          <h2 className="font-bold mb-4">Conversations</h2>
          <button className="btn w-full mb-3" onClick={startNew} disabled={loading}>New conversation</button>
          <select className="w-full mb-3" aria-label="Filter by channel" value={channelFilter} onChange={event => setChannelFilter(event.target.value)}>
            <option value="">All channels</option>
            {Object.entries(CHANNELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <div className="space-y-2">
            {conversations.filter(c => !channelFilter || c.channel === channelFilter).map(c => (
              <button
                key={c.id}
                onClick={() => void run(() => loadDetail(c.id))} disabled={loading}
                className="w-full text-left p-3 rounded-lg border hover:bg-gray-50"
              >
                <div className="font-semibold">#{c.id} · {CHANNELS[c.channel as keyof typeof CHANNELS] ?? c.channel} · {c.status}</div>
                <div className="text-xs text-gray-500">{c.subject || "Customer support"}</div>
              </button>
            ))}
            {!conversations.some(c => !channelFilter || c.channel === channelFilter) && <p className="text-sm text-gray-500">No conversations yet.</p>}
          </div>
        </aside>

        <section className="card min-h-[650px] flex flex-col">
          {selected ? (
            <>
              <div className="border-b pb-3 mb-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-bold">{selected.customer.name}</h2>
                  <button className="btn secondary" disabled={loading} onClick={changeStatus}>{selected.conversation.status === "closed" ? "Reopen" : "Close conversation"}</button>
                </div>
                <p className="text-sm text-gray-500">
                  {selected.customer.email || "No email"} · LTV ₹{selected.customer.lifetime_value.toLocaleString()}
                </p>
              </div>
              <div className="flex-1 space-y-3 overflow-auto">
                {selected.messages.map(m => (
                  <div key={m.id} className={`p-3 rounded-xl max-w-[85%] ${m.sender_type === "customer" ? "bg-gray-100" : "bg-indigo-50 ml-auto"}`}>
                    <div className="text-xs font-bold mb-1">{m.sender_type.replaceAll("_", " ").toUpperCase()}</div>
                    <div>{m.text}</div>
                  </div>
                ))}
              </div>
              <form className="mt-4 space-y-2" onSubmit={saveNote}>
                <textarea aria-label="Internal note" placeholder="Add an internal note" required rows={2} maxLength={4000} value={note} onChange={event => setNote(event.target.value)} />
                <button className="btn secondary" disabled={loading}>Save note</button>
              </form>
            </>
          ) : (
            <h2 className="font-bold text-lg">New conversation</h2>
          )}
          {selected?.conversation.status !== "closed" && <form className="mt-4 space-y-2" onSubmit={sendMessage}>
            {!selected && <div className="grid gap-2 sm:grid-cols-2">
              <label>Customer ID<input required maxLength={120} value={customerId} onChange={event => setCustomerId(event.target.value)} /></label>
              <label>Customer name<input required maxLength={120} value={customerName} onChange={event => setCustomerName(event.target.value)} /></label>
              <label>Email<input type="email" value={customerEmail} onChange={event => setCustomerEmail(event.target.value)} /></label>
              <label>Phone<input type="tel" maxLength={40} value={customerPhone} onChange={event => setCustomerPhone(event.target.value)} /></label>
              <label>Channel<select className="block w-full" value={channel} onChange={event => setChannel(event.target.value)}>
                {Object.entries(CHANNELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select></label>
              <label>Subject<input maxLength={255} value={subject} onChange={event => setSubject(event.target.value)} /></label>
            </div>}
            <label className="block">Customer message<textarea required rows={3} placeholder={channel === "voice" ? "Paste a voice transcript" : "Paste or enter an inbound message"} value={message} onChange={e => setMessage(e.target.value)} /></label>
            <p className="text-sm text-gray-500">Manual intake. Draft responses stay in the inbox.</p>
            <button className="btn" disabled={loading}>{loading ? "Processing…" : "Send & Analyze"}</button>
          </form>}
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

          {selected?.insight?.sources.length ? <div className="card">
            <h2 className="font-bold mb-3">Policy sources</h2>
            <ul className="list-disc pl-5 text-sm">{selected.insight.sources.map(source =>
              <li key={source.id}>{String(source.metadata.title ?? source.id).replaceAll("-", " ")}</li>)}</ul>
          </div> : null}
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
      </section>}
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
