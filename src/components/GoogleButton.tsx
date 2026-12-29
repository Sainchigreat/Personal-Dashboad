import { useEffect, useRef, useState } from "react";
import { api } from "../lib/api";

type GoogleIdentity = {
  initialize(options: {
    client_id: string;
    nonce: string;
    callback: (response: { credential: string }) => void;
  }): void;
  renderButton(
    element: HTMLElement,
    options: Record<string, string | number>,
  ): void;
};
declare global {
  interface Window {
    google?: { accounts?: { id?: GoogleIdentity } };
  }
}

let loading: Promise<GoogleIdentity> | undefined;
function loadIdentity() {
  if (window.google?.accounts?.id)
    return Promise.resolve(window.google.accounts.id);
  if (!loading) {
    loading = new Promise<GoogleIdentity>((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.onload = () => {
        const identity = window.google?.accounts?.id;
        if (identity) resolve(identity);
        else reject(new Error("Google sign-in unavailable."));
      };
      script.onerror = () => reject(new Error("Google sign-in unavailable."));
      document.head.appendChild(script);
    }).catch((error) => {
      loading = undefined;
      throw error;
    });
  }
  return loading;
}

export default function GoogleButton({
  onCredential,
}: {
  onCredential: (credential: string) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const callback = useRef(onCredential);
  callback.current = onCredential;
  const [retry, setRetry] = useState(0);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const node = host.current;
    if (!node) return;
    let active = true;
    setFailed(false);
    Promise.all([
      loadIdentity(),
      api<{ clientId: string; nonce: string }>("/auth/google/challenge"),
    ])
      .then(([identity, challenge]) => {
        if (!active) return;
        identity.initialize({
          client_id: challenge.clientId,
          nonce: challenge.nonce,
          callback: ({ credential }) => {
            if (active) callback.current(credential);
          },
        });
        identity.renderButton(node, {
          type: "standard",
          theme: "outline",
          size: "large",
          shape: "rectangular",
          text: "continue_with",
          width: Math.min(400, node.clientWidth),
        });
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
      node.replaceChildren();
    };
  }, [retry]);
  return (
    <div className="google-signin">
      <div ref={host} />
      {failed && (
        <button
          type="button"
          className="button secondary wide"
          onClick={() => setRetry((value) => value + 1)}
        >
          Retry Google sign-in
        </button>
      )}
    </div>
  );
}
