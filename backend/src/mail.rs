use lettre::{
    message::MultiPart, transport::smtp::authentication::Credentials, AsyncSmtpTransport,
    AsyncTransport, Message, Tokio1Executor,
};

use crate::config::Config;

pub struct Mailer {
    transport: Option<AsyncSmtpTransport<Tokio1Executor>>,
    from: String,
}

impl Mailer {
    pub fn from_config(cfg: &Config) -> anyhow::Result<Self> {
        let Some(s) = &cfg.smtp else {
            tracing::warn!("SMTP não configurado: links de convite serão apenas exibidos no painel");
            return Ok(Self { transport: None, from: String::new() });
        };
        let mut b = if s.port == 465 {
            AsyncSmtpTransport::<Tokio1Executor>::relay(&s.host)?
        } else {
            AsyncSmtpTransport::<Tokio1Executor>::starttls_relay(&s.host)?
        }
        .port(s.port);
        if let (Some(u), Some(p)) = (&s.user, &s.pass) {
            b = b.credentials(Credentials::new(u.clone(), p.clone()));
        }
        Ok(Self { transport: Some(b.build()), from: s.from.clone() })
    }

    pub fn enabled(&self) -> bool {
        self.transport.is_some()
    }

    pub async fn send(&self, to: &str, subject: &str, text: String, html: String) -> anyhow::Result<()> {
        let Some(t) = &self.transport else {
            tracing::info!(%to, %subject, "e-mail não enviado (SMTP desativado)");
            return Ok(());
        };
        let msg = Message::builder()
            .from(self.from.parse()?)
            .to(to.parse()?)
            .subject(subject)
            .multipart(MultiPart::alternative_plain_html(text, html))?;
        t.send(msg).await?;
        Ok(())
    }
}

fn esc(s: &str) -> String {
    s.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;").replace('"', "&quot;")
}

pub fn invite_email(link: &str, role_label: &str, inviter: &str, message: Option<&str>) -> (String, String) {
    let msg_text = message.map(|m| format!("\n\nMensagem: {m}\n")).unwrap_or_default();
    let text = format!(
        "Olá!\n\n{inviter} convidou você para fazer parte do portal da AJE-Brasil \
         (Associação Jurídico-Espírita do Brasil) como {role_label}.{msg_text}\n\n\
         Para criar seu acesso, abra o link abaixo:\n{link}\n\n\
         Se você não esperava este convite, ignore este e-mail."
    );
    let msg_html = message
        .map(|m| format!(
            r#"<blockquote style="margin:20px 0;padding:12px 16px;border-left:3px solid #c8a45c;background:#faf6ec;color:#3b3a36;font-style:italic">{}</blockquote>"#,
            esc(m)
        ))
        .unwrap_or_default();
    let html = format!(
        r#"<!doctype html><html><body style="margin:0;background:#f4f1ea;font-family:Georgia,serif">
<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:40px 16px">
<table width="560" cellpadding="0" cellspacing="0" style="background:#fff;border-radius:14px;overflow:hidden;box-shadow:0 6px 30px rgba(20,30,60,.08)">
<tr><td style="background:#14213d;padding:28px 36px;color:#f4e9cf;font-size:20px;letter-spacing:.5px">AJE&#8209;Brasil</td></tr>
<tr><td style="padding:36px;color:#22252c;font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:1.6">
<p style="margin-top:0;font-family:Georgia,serif;font-size:22px;color:#14213d">Você foi convidado(a)</p>
<p><strong>{inviter}</strong> convidou você para fazer parte do portal da Associação Jurídico-Espírita do Brasil como <strong>{role}</strong>.</p>
{msg_html}
<p style="margin:28px 0"><a href="{link}" style="background:#14213d;color:#fff;text-decoration:none;padding:14px 26px;border-radius:999px;display:inline-block">Criar meu acesso</a></p>
<p style="font-size:13px;color:#6b6f78">Ou copie este endereço no navegador:<br><span style="word-break:break-all">{link}</span></p>
</td></tr></table></td></tr></table></body></html>"#,
        inviter = esc(inviter),
        role = esc(role_label),
        link = esc(link),
    );
    (text, html)
}
