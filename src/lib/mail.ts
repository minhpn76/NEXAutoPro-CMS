import { Resend } from "resend";

export interface Mail {
  to: string;
  subject: string;
  text: string;
}

/**
 * Sends mail through MAIL_DRIVER: `resend` (real), `console` (printed, development only, so the OTP can be read
 * off the terminal), `memory` (kept in [outbox] for tests).
 */
export const mailer = {
  outbox: [] as Mail[],
  async send(mail: Mail) {
    switch (process.env.MAIL_DRIVER) {
      case "memory":
        mailer.outbox.push(mail);
        return;
      case "resend": {
        const { error } = await new Resend(process.env.RESEND_API_KEY).emails.send({
          from: process.env.MAIL_FROM ?? "no-reply@example.com", to: mail.to, subject: mail.subject, text: mail.text,
        });
        if (error) throw new Error(`mail not sent: ${error.name}`);
        return;
      }
      default:
        if (process.env.NODE_ENV === "development") console.log(`\n[mail] to ${mail.to}: ${mail.subject}\n${mail.text}\n`);
        else console.warn("[mail] MAIL_DRIVER not set: mail dropped");
    }
  },
};

const OTP_TEXT: Record<string, { register: string; reset: string; body: (code: string) => string }> = {
  en: { register: "Your NEXAuto Pro code", reset: "Reset your NEXAuto Pro password", body: (c) => `Your code is ${c}. It is valid for 10 minutes.` },
  vi: { register: "Mã xác minh NEXAuto Pro", reset: "Đặt lại mật khẩu NEXAuto Pro", body: (c) => `Mã của bạn là ${c}. Mã có hiệu lực trong 10 phút.` },
  th: { register: "รหัสยืนยัน NEXAuto Pro", reset: "รีเซ็ตรหัสผ่าน NEXAuto Pro", body: (c) => `รหัสของคุณคือ ${c} ใช้ได้ภายใน 10 นาที` },
  lo: { register: "ລະຫັດຢືນຢັນ NEXAuto Pro", reset: "ຕັ້ງລະຫັດຜ່ານ NEXAuto Pro ໃໝ່", body: (c) => `ລະຫັດຂອງທ່ານແມ່ນ ${c} ໃຊ້ໄດ້ພາຍໃນ 10 ນາທີ` },
};

export function otpMail(to: string, code: string, purpose: "register" | "reset", locale: string): Mail {
  const t = OTP_TEXT[locale] ?? OTP_TEXT.en;
  return { to, subject: t[purpose], text: t.body(code) };
}
