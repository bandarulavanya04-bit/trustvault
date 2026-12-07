"use client";

import { useEffect, useRef, useState } from "react";
import { DOCUMENTS_BUCKET } from "@/lib/storage-config";
import { getBrowserStorageClient } from "@/lib/storage-browser";

type DocumentItem = { id: string; displayName: string; mimeType: string; size: number; permission?: string };

async function responseError(response: Response, fallback: string) {
  try {
    const body: unknown = await response.json();
    if (
      typeof body === "object" &&
      body !== null &&
      "error" in body &&
      typeof body.error === "string"
    ) {
      return body.error;
    }
  } catch {
    return fallback;
  }
  return fallback;
}

function isUploadPreparation(value: unknown): value is { id: string; storageKey: string; token: string } {
  return (
    typeof value === "object" &&
    value !== null &&
    "id" in value &&
    typeof value.id === "string" &&
    "storageKey" in value &&
    typeof value.storageKey === "string" &&
    "token" in value &&
    typeof value.token === "string"
  );
}

async function cancelPendingUpload(id: string) {
  try {
    const response = await fetch(`/api/documents/${id}/upload`, { method: "DELETE" });
    if (!response.ok) {
      console.error("Unable to cancel document upload", await responseError(response, "Cleanup failed"));
    }
  } catch (error) {
    console.error("Unable to reach the upload cleanup endpoint", error);
  }
}

export default function Dashboard() {
  const [user, setUser] = useState<{ email: string; role: string } | null>(null);
  const [tab, setTab] = useState<"owned" | "shared">("owned");
  const [docs, setDocs] = useState<DocumentItem[]>([]);
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<"login" | "signup">("login");
  const [uploadOpen, setUploadOpen] = useState(false);
  const [shareId, setShareId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  async function load() {
    const me = await fetch("/api/auth/me");
    if (me.ok) setUser(await me.json());
    else setUser(null);
    const response = await fetch(`/api/documents/${tab}`);
    if (response.ok) setDocs(await response.json());
  }

  useEffect(() => { load(); }, [tab]);

  async function auth(mode: "login" | "signup", form: FormData) {
    setError("");
    const response = await fetch(`/api/auth/${mode}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: form.get("email"), password: form.get("password") }),
    });
    if (!response.ok) {
      const payload: { error?: string } | null = await response.json().catch(() => null);
      setError(payload?.error || "Unable to sign in. Please try again.");
      return;
    }
    setAuthOpen(false);
    await load();
  }

  async function upload(form: FormData) {
    setError("");
    const file = form.get("file");
    if (!(file instanceof File)) { setError("Select a file to upload"); return; }

    let response: Response;
    try {
      response = await fetch("/api/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          originalName: file.name,
          displayName: form.get("displayName"),
          mimeType: file.type,
          size: file.size,
        }),
      });
    } catch {
      setError("Unable to start the upload. Check your connection and try again.");
      return;
    }
    if (!response.ok) { setError(await responseError(response, "Unable to start the upload")); return; }

    const preparation: unknown = await response.json().catch(() => null);
    if (!isUploadPreparation(preparation)) {
      setError("The server returned an invalid upload response");
      return;
    }

    try {
      const { error: uploadError } = await getBrowserStorageClient()
        .storage
        .from(DOCUMENTS_BUCKET)
        .uploadToSignedUrl(preparation.storageKey, preparation.token, file, { contentType: file.type });
      if (uploadError) throw uploadError;
    } catch (uploadError) {
      await cancelPendingUpload(preparation.id);
      setError(uploadError instanceof Error ? uploadError.message : "Unable to upload the document");
      return;
    }

    let completion: Response;
    try {
      completion = await fetch(`/api/documents/${preparation.id}/finalize`, { method: "POST" });
    } catch {
      try {
        const status = await fetch(`/api/documents/${preparation.id}`);
        if (status.ok) {
          setUploadOpen(false);
          await load();
          return;
        }
      } catch (error) {
        console.error("Unable to confirm document upload status", error);
      }
      setError("The upload may have completed. Refresh the document list before trying again.");
      await load();
      return;
    }
    if (!completion.ok) {
      const message = await responseError(completion, "Unable to finish the upload");
      await cancelPendingUpload(preparation.id);
      setError(message);
      return;
    }

    setUploadOpen(false);
    await load();
  }

  async function share(form: FormData) {
    if (!shareId) return;
    setError("");
    const response = await fetch(`/api/documents/${shareId}/shares`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recipientEmail: form.get("recipientEmail"), permission: form.get("permission") }),
    });
    if (!response.ok) { setError((await response.json()).error || "Unable to share"); return; }
    setShareId(null);
  }

  async function revoke(documentId: string, recipientId: string) {
    await fetch(`/api/documents/${documentId}/shares/${recipientId}`, { method: "DELETE" });
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">TrustVault</div>
        <nav>
          <a href="/">Brief</a>
          {user ? <button onClick={logout}>Log out</button> : <button onClick={() => { setAuthMode("login"); setAuthOpen(true); }}>Sign in</button>}
        </nav>
      </header>
      <main className="dashboard">
        <h1>My documents</h1>
        <div className="toolbar">
          <div className="tabs" role="tablist">
            <button className={tab === "owned" ? "active" : ""} onClick={() => setTab("owned")}>Owned by me</button>
            <button className={tab === "shared" ? "active" : ""} onClick={() => setTab("shared")}>Shared with me</button>
          </div>
          {tab === "owned" && <button className="primary" onClick={() => user ? setUploadOpen(true) : setAuthOpen(true)}>+ Upload document</button>}
        </div>
        <div className="cards">
          {!user ? <div className="empty">Sign in to view and manage secure documents.</div> :
            docs.length === 0 ? <div className="empty">{tab === "owned" ? "You have not uploaded any documents yet." : "No documents have been shared with you."}</div> :
            docs.map((doc) => (
              <article className="card" key={doc.id}>
                <h3>{doc.displayName}</h3>
                <div className="meta">{doc.mimeType} · {Math.max(1, Math.round(doc.size / 1024))} KB</div>
                {doc.permission && <div style={{ marginTop: 10 }}><span className="badge">{doc.permission}</span></div>}
                <div className="actions">
                  <a href={`/api/documents/${doc.id}/view`} target="_blank">View</a>
                  {tab === "owned" || doc.permission === "DOWNLOAD" ? <a href={`/api/documents/${doc.id}/download`}>Download</a> : null}
                  {tab === "owned" && <button onClick={() => setShareId(doc.id)}>Share</button>}
                  {tab === "owned" && <button onClick={() => revoke(doc.id, prompt("Recipient user ID") || "")}>Revoke</button>}
                </div>
              </article>
            ))}
        </div>
      </main>

      {authOpen && (
        <div className="modal-backdrop" role="presentation">
          <form className="modal" onSubmit={(e) => { e.preventDefault(); auth(authMode, new FormData(e.currentTarget)); }}>
            <h2>{authMode === "signup" ? "Create your account" : "Welcome to TrustVault"}</h2>
            <div className="field"><label htmlFor="email">Email</label><input id="email" name="email" type="email" required /></div>
            <div className="field"><label htmlFor="password">Password</label><input id="password" name="password" type="password" minLength={authMode === "signup" ? 12 : 1} required /></div>
            {error && <div className="error">{error}</div>}
            <div className="modal-actions">
              <button type="button" onClick={() => setAuthOpen(false)}>Cancel</button>
              <button type="button" onClick={() => { setError(""); setAuthMode(authMode === "login" ? "signup" : "login"); }}>
                {authMode === "signup" ? "Sign in instead" : "Create account"}
              </button>
              <button type="submit" className="primary">{authMode === "signup" ? "Sign up" : "Sign in"}</button>
            </div>
          </form>
        </div>
      )}
      {uploadOpen && (
        <div className="modal-backdrop">
          <form className="modal" onSubmit={(e) => { e.preventDefault(); const form = new FormData(e.currentTarget); upload(form); }}>
            <h2>Upload document</h2>
            <div className="field"><label htmlFor="displayName">Display name</label><input id="displayName" name="displayName" /></div>
            <div className="field"><label htmlFor="file">File</label><input ref={fileRef} id="file" name="file" type="file" accept=".pdf,.txt,.png,.jpg,.jpeg" required /></div>
            {error && <div className="error">{error}</div>}
            <div className="modal-actions"><button type="button" onClick={() => setUploadOpen(false)}>Cancel</button><button type="submit" className="primary">Upload</button></div>
          </form>
        </div>
      )}
      {shareId && (
        <div className="modal-backdrop">
          <form className="modal" onSubmit={(e) => { e.preventDefault(); share(new FormData(e.currentTarget)); }}>
            <h2>Share document</h2>
            <div className="field"><label htmlFor="recipientEmail">Recipient email</label><input id="recipientEmail" name="recipientEmail" type="email" required /></div>
            <div className="field"><label htmlFor="permission">Permission</label><select id="permission" name="permission"><option value="VIEW">View</option><option value="DOWNLOAD">Download</option></select></div>
            {error && <div className="error">{error}</div>}
            <div className="modal-actions"><button type="button" onClick={() => setShareId(null)}>Cancel</button><button type="submit" className="primary">Share</button></div>
          </form>
        </div>
      )}
    </div>
  );
}
