import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";

const TIMESTAMP_TOLERANCE_SECONDS = 300;

type ResendWebhookEvent = {
  type?: string;
  created_at?: string;
  data?: {
    email_id?: string;
    from?: string;
    to?: string[];
    subject?: string;
  };
};

function verifyResendSignature(
  rawBody: string,
  svixId: string,
  svixTimestamp: string,
  svixSignature: string,
  secret: string
): boolean {
  const timestampSeconds = Number(svixTimestamp);
  if (!Number.isFinite(timestampSeconds)) {
    return false;
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSeconds - timestampSeconds) > TIMESTAMP_TOLERANCE_SECONDS) {
    return false;
  }

  const keyBase64 = secret.startsWith("whsec_") ? secret.slice(6) : secret;
  const key = Buffer.from(keyBase64, "base64");
  const signedContent = `${svixId}.${svixTimestamp}.${rawBody}`;
  const expected = createHmac("sha256", key).update(signedContent).digest("base64");
  const expectedBuffer = Buffer.from(expected, "utf8");

  for (const part of svixSignature.split(" ")) {
    const [version, signature] = part.split(",", 2);
    if (version !== "v1" || !signature) continue;
    const signatureBuffer = Buffer.from(signature, "utf8");
    if (
      signatureBuffer.length === expectedBuffer.length &&
      timingSafeEqual(signatureBuffer, expectedBuffer)
    ) {
      return true;
    }
  }

  return false;
}

export async function POST(request: Request) {
  const secret = process.env.RESEND_WEBHOOK_SECRET;
  if (!secret) {
    return NextResponse.json(
      { error: "Resend webhook verification is not configured." },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }

  const svixId = request.headers.get("svix-id");
  const svixTimestamp = request.headers.get("svix-timestamp");
  const svixSignature = request.headers.get("svix-signature");

  if (!svixId || !svixTimestamp || !svixSignature) {
    return NextResponse.json(
      { error: "Resend webhook signature headers are missing." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const rawBody = await request.text();
  if (!verifyResendSignature(rawBody, svixId, svixTimestamp, svixSignature, secret)) {
    return NextResponse.json(
      { error: "Resend webhook signature is invalid." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  let event: ResendWebhookEvent;
  try {
    event = JSON.parse(rawBody) as ResendWebhookEvent;
  } catch {
    return NextResponse.json(
      { error: "Request body must be valid JSON." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const eventType = event.type ?? "unknown";
  if (eventType === "email.bounced" || eventType === "email.complained") {
    console.warn("Resend delivery issue:", {
      type: eventType,
      emailId: event.data?.email_id ?? null,
    });
  } else {
    console.info("Resend webhook event received:", {
      type: eventType,
      emailId: event.data?.email_id ?? null,
    });
  }

  return NextResponse.json(
    { received: true, type: eventType },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}
