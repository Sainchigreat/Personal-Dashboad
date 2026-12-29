import PasswordField from "../components/PasswordField";
import GoogleButton from "../components/GoogleButton";
import { useState, type FormEvent } from "react";
import { ArrowRight } from "lucide-react";
import { api, setCsrf, setPreviewToken } from "../lib/api";
import { browserStorage } from "../lib/storage";
import { invitationToken } from "../lib/invite";
import type { AuthStatus } from "../types";
import { Logo } from "../components/UI";

type Mode = "signin" | "signup";

export default function Auth({
  status,
  onAuthenticated,
  onSignOut,
}: {
  status: AuthStatus;
  onAuthenticated: () => Promise<void>;
  onSignOut: () => Promise<void>;
}) {
  const inviteToken = invitationToken();
  const joining = Boolean(inviteToken);
  // Both options are always visible. A brand-new deployment starts on sign-up;
  // returning visitors start on sign-in and can switch with one click.
  const [mode, setMode] = useState<Mode>(
    status.needsSetup ? "signup" : "signin",
  );
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState<{
    email: string;
    credential: string;
  } | null>(null);
  const signingUp = joining || mode === "signup";

  function switchMode(next: Mode) {
    setLink(null);
    setMode(next);
    setError("");
    setSuccess("");
  }

  async function continueWithGoogle(credential: string, password?: string) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await api<{ csrfToken: string } | { linkEmail: string }>(
        "/auth/google",
        {
          method: "POST",
          body: { credential, password, inviteToken: inviteToken || undefined },
        },
      );
      if ("linkEmail" in result) {
        setLink({ email: result.linkEmail, credential });
        return;
      }
      setCsrf(result.csrfToken);
      if (joining) history.replaceState(null, "", "/");
      await onAuthenticated();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Unable to sign in with Google.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (link)
      return continueWithGoogle(
        link.credential,
        String(new FormData(event.currentTarget).get("password") || ""),
      );
    setError("");
    setSuccess("");
    setBusy(true);
    const fields = new FormData(event.currentTarget);
    try {
      const password = String(fields.get("password") || "");
      if (signingUp && password.length < 6) {
        setError("Use a password with at least 6 characters.");
        return;
      }
      const body: Record<string, string> = {
        email: String(fields.get("email") || "").trim(),
        password,
      };
      if (signingUp) body.name = String(fields.get("name") || "").trim();
      if (inviteToken) body.inviteToken = inviteToken;
      const result = await api<{ csrfToken: string }>(
        signingUp ? "/auth/register" : "/auth/login",
        { method: "POST", body },
      );
      setCsrf(result.csrfToken);
      setSuccess(
        signingUp ? "Account created. Opening your workspace…" : "Signed in.",
      );
      if (joining) history.replaceState(null, "", "/");
      await onAuthenticated();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to continue.");
    } finally {
      setBusy(false);
    }
  }

  async function openPreview() {
    setBusy(true);
    setError("");
    try {
      const result = await api<{ csrfToken: string; previewToken: string }>(
        "/auth/preview",
        { method: "POST" },
      );
      setCsrf(result.csrfToken);
      setPreviewToken(result.previewToken);
      browserStorage.remove("momentum-preview-signed-out");
      await onAuthenticated();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to open preview.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-page">
      <div className="auth-card">
        <h1>
          <Logo />
        </h1>
        {joining && (
          <>
            <h2>Join your team</h2>
            <p>
              {status.authenticated
                ? "Sign out of " + status.email + " to accept this invitation."
                : "Use the email address on your invitation."}
            </p>
          </>
        )}
        {!joining && (
          <div className="auth-tabs" role="tablist" aria-label="Account access">
            <button
              type="button"
              role="tab"
              aria-selected={mode === "signin"}
              className={mode === "signin" ? "active" : ""}
              onClick={() => switchMode("signin")}
            >
              Sign in
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "signup"}
              className={mode === "signup" ? "active" : ""}
              onClick={() => switchMode("signup")}
            >
              Create account
            </button>
          </div>
        )}

        {joining && status.authenticated ? (
          <div className="auth-form">
            {error && (
              <div className="form-error" role="alert">
                {error}
              </div>
            )}
            <button
              className="button primary wide"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setError("");
                try {
                  await onSignOut();
                } catch (e) {
                  setError(
                    e instanceof Error ? e.message : "Unable to sign out.",
                  );
                } finally {
                  setBusy(false);
                }
              }}
            >
              Sign out to join <ArrowRight size={16} />
            </button>
            <a href="/">Keep current account</a>
          </div>
        ) : (
          <form
            onSubmit={submit}
            className="auth-form"
            key={link ? "link" : mode}
          >
            {link ? (
              <>
                <div>
                  Link Google to <strong>{link.email}</strong>
                </div>
                <PasswordField
                  label="Current Momentum password"
                  required
                  autoComplete="current-password"
                />
              </>
            ) : (
              <>
                {status.googleEnabled && !status.browserDemo && (
                  <>
                    <GoogleButton onCredential={continueWithGoogle} />
                    <div className="auth-divider">
                      <span>or</span>
                    </div>
                  </>
                )}
                {signingUp && (
                  <label>
                    Name
                    <input
                      name="name"
                      placeholder="Your name"
                      required
                      minLength={1}
                      maxLength={100}
                      autoComplete="name"
                    />
                  </label>
                )}
                <label>
                  Email address
                  <input
                    name="email"
                    type="email"
                    placeholder="you@example.com"
                    required
                    autoComplete="email"
                  />
                </label>
                <PasswordField
                  minLength={signingUp ? 6 : undefined}
                  maxLength={200}
                  placeholder={
                    signingUp ? "6 characters minimum" : "Enter your password"
                  }
                  required
                  autoComplete={signingUp ? "new-password" : "current-password"}
                />
              </>
            )}

            {error && (
              <div className="form-error" role="alert">
                {error}
              </div>
            )}
            {success && (
              <div className="form-success" role="status">
                {success}
              </div>
            )}
            <button className="button primary wide" disabled={busy}>
              {busy
                ? "Please wait…"
                : link
                  ? "Link and sign in"
                  : joining
                    ? "Create team account"
                    : mode === "signup"
                      ? "Create account"
                      : "Sign in"}{" "}
              <ArrowRight size={16} />
            </button>
            {link && (
              <button
                type="button"
                className="button secondary wide"
                onClick={() => switchMode(mode)}
              >
                Cancel
              </button>
            )}
          </form>
        )}
        {status.googleEnabled && !status.browserDemo && (
          <a className="privacy-link" href="/privacy.html" target="_blank" rel="noreferrer">
            Privacy policy
          </a>
        )}
        {status.previewEnabled && !joining && (
          <>
            <div className="auth-divider">
              <span>OR</span>
            </div>
            <button
              className="button secondary wide"
              onClick={openPreview}
              disabled={busy}
            >
              Open sandbox preview <ArrowRight size={16} />
            </button>
            <p className="preview-warning">
              Preview only. Don’t enter personal data.
            </p>
          </>
        )}
      </div>
    </main>
  );
}
