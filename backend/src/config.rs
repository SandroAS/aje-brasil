use std::env;

#[derive(Clone, Debug)]
pub struct SmtpConfig {
    pub host: String,
    pub port: u16,
    pub user: Option<String>,
    pub pass: Option<String>,
    pub from: String,
}

#[derive(Clone, Debug)]
pub struct Config {
    pub database_url: String,
    pub bind_addr: String,
    pub public_url: String,
    pub upload_dir: String,
    pub cookie_secure: bool,
    pub session_days: i64,
    pub invite_days: i64,
    pub max_upload_mb: usize,
    pub superadmin_email: Option<String>,
    pub superadmin_password: Option<String>,
    pub superadmin_name: String,
    pub smtp: Option<SmtpConfig>,
    pub seed_demo: bool,
}

fn var(k: &str) -> Option<String> {
    env::var(k).ok().map(|v| v.trim().to_string()).filter(|v| !v.is_empty())
}

fn flag(k: &str, default: bool) -> bool {
    var(k)
        .map(|v| matches!(v.to_lowercase().as_str(), "1" | "true" | "yes" | "on"))
        .unwrap_or(default)
}

impl Config {
    pub fn from_env() -> anyhow::Result<Self> {
        let database_url =
            var("DATABASE_URL").ok_or_else(|| anyhow::anyhow!("DATABASE_URL não definido"))?;
        let public_url = var("PUBLIC_URL")
            .unwrap_or_else(|| "http://localhost:5173".into())
            .trim_end_matches('/')
            .to_string();
        let smtp = var("SMTP_HOST").map(|host| SmtpConfig {
            host,
            port: var("SMTP_PORT").and_then(|p| p.parse().ok()).unwrap_or(587),
            user: var("SMTP_USER"),
            pass: var("SMTP_PASS"),
            from: var("SMTP_FROM").unwrap_or_else(|| "AJE-Brasil <nao-responda@localhost>".into()),
        });
        Ok(Self {
            database_url,
            bind_addr: var("BIND_ADDR").unwrap_or_else(|| "0.0.0.0:8080".into()),
            cookie_secure: flag("COOKIE_SECURE", public_url.starts_with("https://")),
            public_url,
            upload_dir: var("UPLOAD_DIR").unwrap_or_else(|| "./data/uploads".into()),
            session_days: var("SESSION_DAYS").and_then(|v| v.parse().ok()).unwrap_or(14),
            invite_days: var("INVITE_DAYS").and_then(|v| v.parse().ok()).unwrap_or(7),
            max_upload_mb: var("MAX_UPLOAD_MB").and_then(|v| v.parse().ok()).unwrap_or(50),
            superadmin_email: var("SUPERADMIN_EMAIL"),
            superadmin_password: var("SUPERADMIN_PASSWORD"),
            superadmin_name: var("SUPERADMIN_NAME").unwrap_or_else(|| "Administrador".into()),
            smtp,
            seed_demo: flag("SEED_DEMO", false),
        })
    }
}
