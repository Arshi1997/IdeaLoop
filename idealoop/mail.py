import os
import smtplib
from html import escape as escape_html
from email.message import EmailMessage


def build_branded_email_html(
    headline: str,
    message: str,
    app_url: str,
    action_label: str | None = None,
    action_url: str | None = None,
    preheader: str | None = None,
) -> str:
    base_url = app_url.rstrip("/")
    safe_headline = escape_html(headline)
    safe_message = escape_html(message).replace("\n", "<br>")
    safe_preheader = escape_html(preheader or message)
    logo_url = escape_html(f"{base_url}/favicon.svg", quote=True)
    hero_url = escape_html(f"{base_url}/idealoop-email-hero.svg", quote=True)
    action = ""
    if action_label and action_url:
        action = f"""
        <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:28px 0 8px">
          <tr>
            <td bgcolor="#7138d8" style="border-radius:8px">
              <a href="{escape_html(action_url, quote=True)}" style="display:inline-block;padding:13px 22px;color:#ffffff;text-decoration:none;font-family:Arial,sans-serif;font-size:15px;font-weight:bold">
                {escape_html(action_label)}
              </a>
            </td>
          </tr>
        </table>
        <p style="margin:12px 0 0;color:#6b7280;font-family:Arial,sans-serif;font-size:12px;line-height:18px">
          If the button does not work, copy this link into your browser:<br>
          <a href="{escape_html(action_url, quote=True)}" style="color:#7138d8;word-break:break-all">{escape_html(action_url)}</a>
        </p>
        """

    return f"""<!doctype html>
<html lang="en">
  <head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head>
  <body style="margin:0;padding:0;background-color:#f4f3fa">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">{safe_preheader}</div>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f4f3fa">
      <tr>
        <td align="center" style="padding:32px 14px">
          <table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:600px;background-color:#ffffff;border-radius:14px;overflow:hidden">
            <tr>
              <td style="padding:22px 30px;background-color:#251449">
                <table role="presentation" cellspacing="0" cellpadding="0" border="0">
                  <tr>
                    <td style="padding-right:10px">
                      <img src="{logo_url}" width="27" height="27" alt="" style="display:block;border:0">
                    </td>
                    <td style="color:#ffffff;font-family:Arial,sans-serif;font-size:19px;font-weight:bold">IdeaLoop</td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td style="padding:0 30px">
                <img src="{hero_url}" width="540" alt="IdeaLoop ideas moving from concept to impact" style="display:block;width:100%;max-width:540px;height:auto;border:0">
              </td>
            </tr>
            <tr>
              <td style="padding:24px 36px 36px">
                <p style="margin:0 0 10px;color:#7138d8;font-family:Arial,sans-serif;font-size:12px;font-weight:bold;letter-spacing:1px;text-transform:uppercase">IDEALOOP UPDATE</p>
                <h1 style="margin:0 0 18px;color:#251449;font-family:Arial,sans-serif;font-size:25px;line-height:32px">{safe_headline}</h1>
                <p style="margin:0;color:#4b5563;font-family:Arial,sans-serif;font-size:15px;line-height:25px">{safe_message}</p>
                {action}
                <hr style="height:1px;margin:30px 0 18px;border:0;background-color:#eeeaf5">
                <p style="margin:0;color:#7b7288;font-family:Arial,sans-serif;font-size:12px;line-height:19px">
                  Keep good ideas moving. This is an automated message from IdeaLoop; replies to this email are not monitored.
                </p>
              </td>
            </tr>
          </table>
          <p style="margin:18px 0 0;color:#8b8499;font-family:Arial,sans-serif;font-size:11px">IdeaLoop &bull; Ideas into impact</p>
        </td>
      </tr>
    </table>
  </body>
</html>"""


def send_email(to_email: str, subject: str, body: str, html: str | None = None) -> bool:
    host = os.getenv("SMTP_HOST", "").strip()
    user = os.getenv("SMTP_USER", "").strip()
    password = os.getenv("SMTP_PASSWORD", "").strip()
    sender = os.getenv("SMTP_FROM", user).strip()
    port = int(os.getenv("SMTP_PORT", "587"))

    if not host or not sender or not to_email:
        return False

    message = EmailMessage()
    message["From"] = sender
    message["To"] = to_email
    message["Subject"] = subject
    message.set_content(body)
    if html:
        message.add_alternative(html, subtype="html")
    else:
        app_url = os.getenv("IDEALOOP_APP_URL", "http://localhost:5173").rstrip("/")
        message.add_alternative(
            build_branded_email_html(subject, body, app_url),
            subtype="html",
        )

    with smtplib.SMTP(host, port, timeout=20) as smtp:
        smtp.ehlo()
        if os.getenv("SMTP_USE_TLS", "true").lower() not in ("false", "0", "no"):
            smtp.starttls()
            smtp.ehlo()
        if user:
            smtp.login(user, password)
        smtp.send_message(message)
    return True
