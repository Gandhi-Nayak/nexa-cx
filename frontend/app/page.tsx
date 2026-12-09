"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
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
  const [statusFilter, setStatusFilter] = useState<"all" | "open" | "closed">("all");
  const [search, setSearch] = useState("");
  const [composer, setComposer] = useState<"message" | "note">("message");
  const [copyResult, setCopyResult] = useState("");
  const timelineEnd = useRef<HTMLDivElement>(null);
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
      startNew();
      setConversations([]);
      setSection("inbox");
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
    setStatusFilter("all");
    setSearch("");
    setError("");
  }

  function startNew() {
    setSelected(null);
    setComposer("message");
    setCopyResult("");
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
    setComposer(data.conversation.status === "closed" ? "note" : "message");
    setCopyResult("");
    setNote("");
    setCustomerId(data.customer.external_id);
    setCustomerName(data.customer.name);
    setCustomerEmail(data.customer.email ?? "");
    setCustomerPhone(data.customer.phone ?? "");
    setChannel(data.conversation.channel);
    setSubject(data.conversation.subject ?? "");
    setSection("inbox");
  }

  async function openThread(id: number) {
    await run(async () => {
      await loadDetail(id);
      if (selected?.conversation.id !== id) setMessage("");
    });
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
      setComposer("note");
      setConversations(await request<Conversation[]>("/conversations"));
    });
  }

  useEffect(() => {
    const node = timelineEnd.current;
    if (node?.parentElement) node.parentElement.scrollTop = node.parentElement.scrollHeight;
  }, [selected, section]);

  const channelName = (value: string) => CHANNELS[value as keyof typeof CHANNELS] ?? value;
  const matching = conversations.filter(row => {
    const term = search.trim().toLowerCase().replace(/^#(?=\d)/, "");
    return (!channelFilter || row.channel === channelFilter)
      && (statusFilter === "all" || row.status === statusFilter)
      && [row.subject ?? "Customer support", String(row.id), channelName(row.channel)].some(value => value.toLowerCase().includes(term));
  });

  async function copyDraft(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopyResult("Draft copied.");
    } catch {
      setCopyResult("Clipboard unavailable. Select the draft text to copy it.");
    }
  }

  if (!token) {
    return (
      <main className="login-layout">
        <section className="login-brand" aria-label="NEXA CX">
          <div className="brand"><span className="brand-mark" aria-hidden="true">N</span> NEXA CX</div>
          <div className="login-headline">
            <p>Customer support</p>
            <h1>Every conversation in one place.</h1>
            <p>Review customer messages, find the right policy, and decide what to do next.</p>
          </div>
        </section>
        <section className="login-panel">
          <form className="login-form" onSubmit={login}>
            <h2>Sign in</h2>
            <p className="muted">Use your NEXA CX account to open your workspace.</p>
            <label htmlFor="login-email">Email</label>
            <input id="login-email" type="email" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)} />
            <label htmlFor="login-password">Password</label>
            <input id="login-password" autoComplete="current-password" required type="password" value={password} onChange={e => setPassword(e.target.value)} />
            <button className="btn" disabled={loading}>{loading ? "Signing in…" : "Sign in"}</button>
            {notice && <p className="notice" role="status">{notice}</p>}
            {error && <p className="error-banner" role="alert">{error}</p>}
          </form>
        </section>
      </main>
    );
  }

  const insight = selected?.insight;
  const closed = selected?.conversation.status === "closed";
  const profileInitial = account?.name.trim().charAt(0).toUpperCase() || "N";

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand"><span className="brand-mark" aria-hidden="true">N</span> NEXA CX</div>
        <nav aria-label="Workspace" className="sidebar-nav">
          {(Object.keys(SECTIONS) as Section[]).filter(item => item !== "audit" || account?.role === "admin").map(item =>
            <button key={item} aria-pressed={section === item}
              onClick={() => { setSection(item); setError(""); }}>{SECTIONS[item]}</button>)}
        </nav>
        <div className="sidebar-account">
          <span className="avatar" aria-hidden="true">{profileInitial}</span>
          <div><strong>{account?.name}</strong><span>{account?.role}</span></div>
          <button onClick={signOut} disabled={loading}>Sign out</button>
        </div>
      </aside>

      <main className="workspace-main">
        <header className="workspace-heading">
          <div><h1>{SECTIONS[section]}</h1>
            {section === "inbox" && <p className="muted">Review messages and draft responses across channels.</p>}
          </div>
          {section === "inbox" && <button className="btn" onClick={startNew} disabled={loading}>+ New conversation</button>}
        </header>
        {error && <p className="error-banner" role="alert">{error}</p>}
        {section === "account" ? <Account account={account} request={request} onPasswordChanged={() => {
          signOut();
          setNotice("Password updated. Sign in with your new password.");
        }} /> : section !== "inbox" ? <Workspace key={section} section={section} request={request}
          isAdmin={account?.role === "admin"} openConversation={id => void openThread(id)} /> :
        <div className="inbox-layout">
          <section className="card queue">
            <h2>Conversations <span className="count">{conversations.length}</span></h2>
            <input type="search" aria-label="Search conversations" placeholder="Search subject or ID" value={search} onChange={event => setSearch(event.target.value)} />
            <div className="queue-filters">
              {(["all", "open", "closed"] as const).map(status => <button key={status} aria-pressed={statusFilter === status}
                onClick={() => setStatusFilter(status)}>{status}</button>)}
            </div>
            <select aria-label="Filter by channel" value={channelFilter} onChange={event => setChannelFilter(event.target.value)}>
              <option value="">All channels</option>
              {Object.entries(CHANNELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
            <div className="queue-list">
              {matching.map(row => <button key={row.id} className="conversation-button"
                aria-pressed={selected?.conversation.id === row.id} disabled={loading} onClick={() => void openThread(row.id)}>
                <span className="conversation-subject">{row.subject || "Customer support"}</span>
                <span className="conversation-meta">#{row.id} · {channelName(row.channel)}
                  <span className={`state-pill ${row.status === "closed" ? "closed" : ""}`}>{row.status}</span>
                </span>
              </button>)}
              {!matching.length && <p className="empty-copy">{conversations.length ? "No conversations match your filters." : "No conversations yet."}</p>}
            </div>
          </section>

          <section className="card thread">
            {selected ? <>
              <header className="thread-heading">
                <div>
                  <p className="thread-channel">{channelName(selected.conversation.channel)} · #{selected.conversation.id}</p>
                  <h2>{selected.conversation.subject || selected.customer.name}</h2>
                  <p className="muted">{selected.conversation.subject ? selected.customer.name : selected.customer.email || selected.customer.external_id}</p>
                </div>
                <button className="btn secondary" disabled={loading} onClick={changeStatus}>{closed ? "Reopen" : "Close conversation"}</button>
              </header>
              <div className="timeline">
                {selected.messages.map(entry => <article key={entry.id} className={`message ${entry.sender_type}`}>
                  <div className="message-heading"><strong>{entry.sender_type === "ai" ? "AI draft" : entry.sender_type === "agent_note" ? "Internal note" : selected.customer.name}</strong>
                    {entry.sender_type === "ai" && <button className="copy-button" onClick={() => void copyDraft(entry.text)}>Copy draft</button>}
                  </div>
                  <p>{entry.text}</p>
                </article>)}
                <div ref={timelineEnd} />
              </div>
              <p className="copy-result" role="status">{copyResult}</p>
              <div className="composer-tabs" aria-label="Compose">
                {!closed && <button aria-pressed={composer === "message"} onClick={() => setComposer("message")}>Customer message</button>}
                <button aria-pressed={composer === "note"} onClick={() => setComposer("note")}>Internal note</button>
              </div>
            </> : <header className="thread-heading"><div><h2>New conversation</h2><p className="muted">Enter a customer message to start a thread.</p></div></header>}

            {selected && composer === "note" ? <form className="composer" onSubmit={saveNote}>
              <label>Internal note<textarea placeholder="Add a note for your team" required rows={3} maxLength={4000} value={note} onChange={event => setNote(event.target.value)} /></label>
              <button className="btn" disabled={loading}>Save note</button>
            </form> : !closed && <form className="composer" onSubmit={sendMessage}>
              {!selected && <div className="intake-fields">
                <label>Customer ID<input required maxLength={120} value={customerId} onChange={event => setCustomerId(event.target.value)} /></label>
                <label>Customer name<input required maxLength={120} value={customerName} onChange={event => setCustomerName(event.target.value)} /></label>
                <label>Email<input type="email" value={customerEmail} onChange={event => setCustomerEmail(event.target.value)} /></label>
                <label>Phone<input type="tel" maxLength={40} value={customerPhone} onChange={event => setCustomerPhone(event.target.value)} /></label>
                <label>Channel<select aria-label="Channel" value={channel} onChange={event => setChannel(event.target.value)}>
                  {Object.entries(CHANNELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select></label>
                <label>Subject<input maxLength={255} value={subject} onChange={event => setSubject(event.target.value)} /></label>
              </div>}
              <label>Customer message<textarea required rows={3} placeholder={channel === "voice" ? "Paste a voice transcript" : "Paste or enter an inbound message"} value={message} onChange={event => setMessage(event.target.value)} /></label>
              <div className="composer-actions">
                <p className="muted">Draft replies stay in the inbox.</p>
                <button className="btn" disabled={loading}>{loading ? "Processing…" : "Send & Analyze"}</button>
              </div>
            </form>}
          </section>

          <aside className="context-panel">
            <section className="card">
              <h2>AI insights</h2>
              {insight ? <>
                <Metric label="Intent" value={insight.intent.replaceAll("_", " ")} />
                <Metric label="Sentiment" value={insight.sentiment} />
                <Metric label="Emotion" value={insight.emotion} />
                <Metric label="Urgency" value={`${insight.urgency_score}/100`} />
                <Metric label="Churn risk" value={`${insight.churn_risk}%`} />
                <Metric label="Confidence" value={`${Math.round(insight.confidence * 100)}%`} />
              </> : <p className="empty-copy">Open a conversation or analyze a message to see its insights.</p>}
            </section>
            {insight && <section className="card">
              <h2>Next best action</h2>
              <span className="badge action-badge">{insight.next_best_action.mode.replaceAll("_", " ")}</span>
              <ul className="context-list">{insight.next_best_action.actions.map(action => <li key={action}>{action}</li>)}</ul>
              <p className="empty-copy">{insight.next_best_action.reason}</p>
            </section>}
            {insight?.sources.length ? <section className="card">
              <h2>Policy sources</h2>
              <ul className="context-list">{insight.sources.map(source =>
                <li key={source.id}>{String(source.metadata.title ?? source.id).replaceAll("-", " ")}</li>)}</ul>
            </section> : null}
            {selected && <section className="card">
              <h2>Customer details</h2>
              <Metric label="Customer ID" value={selected.customer.external_id} />
              {selected.customer.email && <Metric label="Email" value={selected.customer.email} />}
              {selected.customer.phone && <Metric label="Phone" value={selected.customer.phone} />}
              <Metric label="Lifetime value" value={`₹${selected.customer.lifetime_value.toLocaleString()}`} />
            </section>}
          </aside>
        </div>}
      </main>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return <div className="metric"><span>{label}</span><strong>{value}</strong></div>;
}
