"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";

export const CHANNELS = {
  webchat: "Web chat",
  whatsapp: "WhatsApp",
  email: "Email",
  voice: "Voice",
  social: "Social",
};

export const SECTIONS = {
  inbox: "Inbox",
  customers: "Customers",
  tickets: "Tickets",
  knowledge: "Knowledge base",
  analytics: "Analytics",
  audit: "Audit log",
  account: "Account",
};

export type Section = keyof typeof SECTIONS;
export type Request = <T>(path: string, options?: RequestInit) => Promise<T>;

type Customer = { id: number; name: string; external_id: string; email: string | null; phone: string | null; churn_risk: number; lifetime_value: number };
type Ticket = { id: number; customer: string; conversation_id: number | null; priority: string; status: string; owner: string | null; reason: string };
type Article = { id: string; title: string; text: string; editable: boolean };
type AuditEvent = { id: number; actor: string; action: string; resource: string; details: Record<string, unknown>; created_at: string };
type Analytics = { customers: number; conversations: number; messages: number; open_tickets: number; channels: Record<string, number>; intents: Record<string, number>; sentiments: Record<string, number> };

const dateLabel = (value: string) => new Date(value.endsWith("Z") || /[+-]\d\d:\d\d$/.test(value) ? value : value + "Z").toLocaleString();

function Table({ columns, children }: { columns: string[]; children: ReactNode }) {
  return <div className="overflow-x-auto">
    <table className="data-table">
      <thead><tr>{columns.map(column => <th key={column}>{column}</th>)}</tr></thead>
      <tbody>{children}</tbody>
    </table>
  </div>;
}

function TicketRow({ ticket, request, openConversation, onError }: {
  ticket: Ticket; request: Request; openConversation: (id: number) => void; onError: (error: string) => void;
}) {
  const [owner, setOwner] = useState(ticket.owner ?? "");
  const [status, setStatus] = useState(ticket.status);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  async function save(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setSaved(false);
    onError("");
    try {
      await request(`/tickets/${ticket.id}`, { method: "PATCH", body: JSON.stringify({ owner, status }) });
      setSaved(true);
    } catch (error) {
      onError((error as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return <tr>
    <td><strong>#{ticket.id}</strong><br />{ticket.customer}</td>
    <td><span className="badge">{ticket.priority}</span></td>
    <td>{ticket.reason}{ticket.conversation_id !== null && <div>
      <button className="text-indigo-700 underline" onClick={() => openConversation(ticket.conversation_id!)}>Open conversation</button>
    </div>}</td>
    <td><form className="flex flex-wrap gap-2 items-center min-w-64" onSubmit={save}>
      <select aria-label={`Ticket ${ticket.id} status`} value={status} onChange={event => { setStatus(event.target.value); setSaved(false); }}>
        <option value="open">Open</option><option value="in_progress">In progress</option><option value="resolved">Resolved</option>
      </select>
      <input className="max-w-40" aria-label={`Ticket ${ticket.id} assignee`} placeholder="Assignee" value={owner} maxLength={120} onChange={event => { setOwner(event.target.value); setSaved(false); }} />
      <button className="btn secondary" disabled={saving}>{saving ? "Saving…" : "Save"}</button>
      {saved && <span role="status">Saved</span>}
    </form></td>
  </tr>;
}

function Knowledge({ articles, request, isAdmin, refresh }: { articles: Article[]; request: Request; isAdmin: boolean; refresh: () => void }) {
  const [editing, setEditing] = useState<Article | null>(null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [search, setSearch] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  async function save(event: FormEvent) {
    event.preventDefault();
    setSending(true);
    setError("");
    try {
      await request(editing ? `/knowledge/${editing.id.slice("article-".length)}` : "/knowledge", {
        method: editing ? "PUT" : "POST", body: JSON.stringify({ title, text: body }),
      });
      setEditing(null);
      setTitle("");
      setBody("");
      refresh();
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setSending(false);
    }
  }

  const filtered = articles.filter(article => `${article.title} ${article.text}`.toLowerCase().includes(search.trim().toLowerCase()));
  return <div className="space-y-4">
    {isAdmin && <form className="space-y-3 rounded-xl border p-4" onSubmit={save}>
      <h3 className="font-semibold">{editing ? "Edit article" : "Add policy article"}</h3>
      <input placeholder="Article title" aria-label="Article title" required maxLength={120} value={title} onChange={event => setTitle(event.target.value)} />
      <textarea placeholder="Policy text" aria-label="Policy text" required maxLength={12000} rows={3} value={body} onChange={event => setBody(event.target.value)} />
      <div className="flex gap-2">
        <button className="btn" disabled={sending}>{sending ? "Saving…" : "Save article"}</button>
        {editing && <button type="button" className="btn secondary" onClick={() => { setEditing(null); setTitle(""); setBody(""); }}>Cancel</button>}
      </div>
      {error && <p className="text-red-700" role="alert">{error}</p>}
    </form>}
    <input placeholder="Search policies" aria-label="Search policies" value={search} onChange={event => setSearch(event.target.value)} />
    <div className="grid gap-3 md:grid-cols-2">
      {filtered.map(article => <article key={article.id} className="rounded-xl border p-4">
        <h3 className="font-semibold mb-2">{article.title}</h3>
        <p className="whitespace-pre-wrap text-sm">{article.text}</p>
        {article.editable && isAdmin && <button className="mt-3 text-indigo-700 underline" onClick={() => { setEditing(article); setTitle(article.title); setBody(article.text); }}>Edit article</button>}
      </article>)}
    </div>
    {!filtered.length && <p>No matching policies.</p>}
  </div>;
}

function Distribution({ title, counts }: { title: string; counts: Record<string, number> }) {
  const max = Math.max(1, ...Object.values(counts));
  return <section className="rounded-xl border p-4">
    <h3 className="font-semibold mb-3">{title}</h3>
    {Object.entries(counts).sort(([, a], [, b]) => b - a).map(([name, count]) => <div className="mb-3" key={name}>
      <div className="flex justify-between text-sm"><span>{name.replaceAll("_", " ")}</span><span>{count}</span></div>
      <div className="h-2 rounded bg-indigo-100"><div className="h-2 rounded bg-indigo-600" style={{ width: `${count / max * 100}%` }} /></div>
    </div>)}
    {!Object.keys(counts).length && <p className="text-sm text-gray-500">No data yet.</p>}
  </section>;
}

export function Workspace({ section, request, isAdmin, openConversation }: {
  section: Exclude<Section, "inbox" | "account">; request: Request; isAdmin: boolean; openConversation: (id: number) => void;
}) {
  const [data, setData] = useState<unknown>(null);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [version, setVersion] = useState(0);
  const [search, setSearch] = useState("");

  useEffect(() => {
    let active = true;
    void request(`/${section}`).then(value => {
      if (active) { setData(value); setLoadError(""); }
    }).catch(error => { if (active) setLoadError(error.message); });
    return () => { active = false; };
  }, [request, section, version]);

  let content: ReactNode;
  if (loadError) {
    content = <p role="alert" className="text-red-700">{loadError}</p>;
  } else if (!data) {
    content = <p role="status">Loading…</p>;
  } else if (section === "customers") {
    const rows = (data as Customer[]).filter(row => [row.name, row.external_id, row.email ?? ""].some(value => value.toLowerCase().includes(search.toLowerCase())));
    content = <><input className="mb-3 max-w-sm" placeholder="Search customers" aria-label="Search customers" value={search} onChange={event => setSearch(event.target.value)} />
      <Table columns={["Customer", "Contact", "Lifetime value", "Churn risk"]}>
        {rows.map(row => <tr key={row.id}><td><strong>{row.name}</strong><br />{row.external_id}</td><td>{row.email || "—"}{row.phone && <><br />{row.phone}</>}</td><td>₹{row.lifetime_value.toLocaleString()}</td><td>{row.churn_risk}%</td></tr>)}
      </Table>{!rows.length && <p>No matching customers.</p>}</>;
  } else if (section === "tickets") {
    const rows = data as Ticket[];
    content = <><Table columns={["Ticket", "Priority", "Reason", "Assignment and status"]}>
      {rows.map(ticket => <TicketRow key={ticket.id} ticket={ticket} request={request} openConversation={openConversation} onError={setActionError} />)}
    </Table>{!rows.length && <p>No escalation tickets yet.</p>}</>;
  } else if (section === "knowledge") {
    content = <Knowledge articles={data as Article[]} isAdmin={isAdmin} request={request} refresh={() => setVersion(value => value + 1)} />;
  } else if (section === "audit") {
    const rows = data as AuditEvent[];
    content = <><Table columns={["Time", "Actor", "Action", "Resource", "Details"]}>
      {rows.map(row => <tr key={row.id}><td>{dateLabel(row.created_at)}</td><td>{row.actor}</td><td>{row.action}</td><td>{row.resource}</td><td className="break-all">{JSON.stringify(row.details)}</td></tr>)}
    </Table>{!rows.length && <p>No audit events yet.</p>}</>;
  } else {
    const stats = data as Analytics;
    content = <><div className="grid grid-cols-2 gap-3 lg:grid-cols-4 mb-4">
      {Object.entries({ Customers: stats.customers, Conversations: stats.conversations, "Customer messages": stats.messages, "Open tickets": stats.open_tickets }).map(([label, count]) =>
        <div key={label} className="rounded-xl bg-indigo-50 p-4"><div className="text-3xl font-bold">{count}</div><div className="text-sm">{label}</div></div>)}
    </div><div className="grid gap-3 lg:grid-cols-3">
      <Distribution title="Conversations by channel" counts={stats.channels} />
      <Distribution title="Detected intents" counts={stats.intents} />
      <Distribution title="Detected sentiment" counts={stats.sentiments} />
    </div></>;
  }

  return <section className="card"><div className="mb-4 flex justify-between items-center">
    <h2 className="text-xl font-bold">{SECTIONS[section]}</h2>
    <button className="btn secondary" onClick={() => setVersion(value => value + 1)}>Refresh</button>
  </div>{actionError && <p className="text-red-700" role="alert">{actionError}</p>}{content}</section>;
}


export function Account({ account, request, onPasswordChanged }: {
  account: { name: string; email: string; role: string } | null;
  request: Request;
  onPasswordChanged: () => void;
}) {
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function save(event: FormEvent) {
    event.preventDefault();
    if (password !== confirmation) {
      setError("The new passwords don’t match.");
      return;
    }
    if (new TextEncoder().encode(password).length > 72) {
      setError("The new password is too long. Use at most 72 bytes.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await request("/auth/password", {
        method: "POST",
        body: JSON.stringify({ current_password: current, new_password: password }),
      });
      onPasswordChanged();
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return <section className="card max-w-xl">
    <h2 className="text-xl font-bold mb-1">Account</h2>
    {account && <p className="text-sm text-gray-600 mb-5">{account.name} · {account.email}</p>}
    <form onSubmit={save} className="space-y-3">
      <h3 className="font-semibold">Change password</h3>
      <label className="block">Current password<input type="password" autoComplete="current-password" required
        value={current} onChange={event => setCurrent(event.target.value)} /></label>
      <label className="block">New password<input type="password" autoComplete="new-password" required minLength={12} maxLength={72}
        value={password} onChange={event => setPassword(event.target.value)} /></label>
      <label className="block">Confirm new password<input type="password" autoComplete="new-password" required minLength={12} maxLength={72}
        value={confirmation} onChange={event => setConfirmation(event.target.value)} /></label>
      <p className="text-sm text-gray-600">Use at least 12 characters. Changing your password signs you out on all devices.</p>
      {error && <p role="alert" className="text-red-700">{error}</p>}
      <button className="btn" disabled={saving}>{saving ? "Updating…" : "Update password"}</button>
    </form>
  </section>;
}
