export default function Home() {
  return (
    <main className="brief">
      <section>
        <h1>The problem</h1>
        <p><strong>TrustVault</strong> — a secure document-sharing system where the wrong person genuinely cannot reach a file, you can prove exactly who did, and when you revoke access it stops working immediately.</p>
      </section>
      <section>
        <h1>The scenario</h1>
        <p>People upload confidential documents and share them with specific colleagues — some may only view, some may download. Access is granted and later revoked.<br />Your job is the part that is easy to get wrong and hard to fake: enforcing <em>who can touch what</em> on the server, and keeping an audit trail you cannot quietly edit.</p>
      </section>
      <section>
        <h1>What the app must do</h1>
        <ol>
          <li><strong>Accounts</strong> — sign up and log in. Sessions and passwords handled server-side.</li>
          <li><strong>Upload</strong> — an owner uploads a document (a file). It is private by default — reachable by no one but the owner until it is shared.</li>
          <li><strong>Share</strong> — the owner grants another user access to a specific document at a permission level: <strong>view</strong> or <strong>download</strong>.</li>
          <li><strong>Access</strong> — a user can open or download a document only at the level shared with them, and only while it is shared. Every check is on the server.</li>
          <li><strong>Revoke</strong> — the owner removes a user&apos;s access. From that moment the user can no longer view or download it — including through any link or id that worked before.</li>
          <li><strong>Audit trail</strong> — every security-relevant action (upload, share, revoke, view, download, login) is recorded with <strong>who, what, which document, and when.</strong></li>
          <li><strong>View the trail</strong> — an owner or admin can read the audit log for their documents. It is append-only: it cannot be edited or deleted through the app.</li>
          <li><strong>My documents</strong> — pages listing what you own and what has been shared with you.</li>
        </ol>
      </section>
      <a className="open-app" href="/dashboard">Open TrustVault</a>
    </main>
  );
}
