"use client";

import Link from "next/link";
import { ArrowLeft, ArrowRight, Mail, ShieldCheck } from "lucide-react";
import { FormEvent, useState } from "react";
import { signIn } from "next-auth/react";
import { isAppConfigured } from "@/lib/neondatabase/config";
import LifeLedgerMark from "@/components/lifeledger-mark";

type AuthCardProps = {
  mode: "login" | "register";
};

export default function AuthCard({ mode }: AuthCardProps) {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState("");

  const configured = isAppConfigured();
  const isRegister = mode === "register";

  async function sendMagicLink(targetEmail: string) {
    const trimmed = targetEmail.trim().toLowerCase();
    if (!trimmed) {
      setError("Enter your email address.");
      return;
    }

    setBusy(true);
    setError("");
    try {
      const result = await signIn("resend", {
        email: trimmed,
        redirect: false,
        callbackUrl: "/account",
      });

      if (result?.error) {
        setError("Could not send the sign-in link. Please verify your email and try again.");
      } else {
        setSentTo(trimmed);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-in could not be completed.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await sendMagicLink(email);
  }

  return (
    <main className="payment-result-page login-page">
      <Link className="brand" href="/">
        <LifeLedgerMark />
        <span>
          Life<span className="brand-light">Ledger</span>
        </span>
      </Link>
      <section className="payment-result-panel login-panel auth-panel">
        <span className="payment-result-icon result-paid">
          <ShieldCheck size={22} />
        </span>
        <span className="eyebrow">SECURE LIFELEDGER ACCOUNT</span>
        <h1>{isRegister ? "Join LifeLedger." : "Sign in."}</h1>
        <p>
          {isRegister
            ? "Enter your email to create your LifeLedger account with a one-click sign-in link."
            : "Enter your email and we will send a one-click sign-in link to your inbox."}
        </p>

        {!configured ? (
          <div className="login-config-note">
            LifeLedger is not configured. Add the required environment variables to the deployment environment.
          </div>
        ) : sentTo ? (
          <div className="login-form" style={{ width: "100%", display: "grid", gap: "10px" }}>
            <p className="auth-message" role="status">
              Check your inbox — we sent a sign-in link to <strong>{sentTo}</strong>.
            </p>
            <button
              className="auth-resend"
              type="button"
              disabled={busy}
              onClick={() => sendMagicLink(sentTo)}
            >
              {busy ? "Sending..." : "Resend sign-in link"}
            </button>
            <button
              className="secondary-button"
              type="button"
              disabled={busy}
              onClick={() => {
                setSentTo(null);
                setError("");
              }}
            >
              Use a different email
            </button>
          </div>
        ) : (
          <>
            <form
              className="login-form"
              onSubmit={handleSubmit}
              style={{ width: "100%", display: "grid", gap: "10px", textAlign: "left" }}
            >
              <label style={{ display: "grid", gap: "5px", color: "#586782", fontSize: "10px", fontWeight: 650 }}>
                Email address
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@example.com"
                  disabled={busy}
                  style={{
                    width: "100%",
                    minHeight: "42px",
                    padding: "8px 11px",
                    border: "1px solid #dce4f4",
                    borderRadius: "5px",
                    fontSize: "13px",
                    background: "white",
                  }}
                />
              </label>
              <button className="ad-submit-button" type="submit" disabled={busy}>
                <Mail size={15} />
                {busy
                  ? "Sending link..."
                  : isRegister
                    ? "Create account with email"
                    : "Send sign-in link"}
                <ArrowRight size={15} />
              </button>
            </form>
            {error && (
              <p className="auth-message auth-error" role="alert">
                {error}
              </p>
            )}
            <p className="auth-resend">
              {isRegister ? (
                <>
                  Already have an account? <Link href="/login">Sign in</Link>
                </>
              ) : (
                <>
                  Do not have an account? <Link href="/register">Join LifeLedger</Link>
                </>
              )}
            </p>
          </>
        )}
        <Link className="payment-return-link" href="/">
          <ArrowLeft size={15} /> Back to LifeLedger
        </Link>
      </section>
    </main>
  );
}
