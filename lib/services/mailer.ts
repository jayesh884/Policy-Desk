import "server-only";
import nodemailer, { type Transporter } from "nodemailer";
import { env } from "@/lib/env";

let transporter: Transporter | null = null;

function getTransporter(): Transporter {
  if (!transporter) {
    const smtp = env.smtp;
    transporter = nodemailer.createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: smtp.secure, // true for 465, false for 587 (STARTTLS)
      requireTLS: !smtp.secure,
      auth: { user: smtp.user, pass: smtp.password },
    });
  }
  return transporter;
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

export async function sendOtpEmail(to: string, customerName: string, code: string, minutesValid: number) {
  const agent = env.agentDisplayName;
  const name = escapeHtml(customerName);
  await getTransporter().sendMail({
    from: env.smtp.from,
    to,
    subject: `${code} is your policy portal verification code`,
    text:
      `Dear ${customerName},\n\n` +
      `Your verification code for the policy portal is ${code}.\n` +
      `It is valid for ${minutesValid} minutes. Do not share this code with anyone.\n\n` +
      `If you did not request this code, you can ignore this email.\n\n— ${agent}`,
    html: `
      <div style="font-family:Arial,Helvetica,sans-serif;max-width:480px;margin:auto;color:#0f172a">
        <h2 style="color:#1e3a8a;margin-bottom:4px">Policy portal verification</h2>
        <p>Dear ${name},</p>
        <p>Use the code below to view your policy details:</p>
        <p style="font-size:32px;letter-spacing:8px;font-weight:bold;color:#1e3a8a;margin:24px 0">${code}</p>
        <p>This code is valid for ${minutesValid} minutes. Never share it with anyone, including the agent's office.</p>
        <p style="color:#64748b;font-size:12px">If you did not request this code, you can ignore this email.</p>
        <p style="color:#64748b;font-size:12px">— ${escapeHtml(agent)}</p>
      </div>`,
  });
}
