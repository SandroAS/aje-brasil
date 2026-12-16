use rand::RngCore;
use serde::Serialize;
use sha2::{Digest, Sha256};
use sqlx::PgPool;
use uuid::Uuid;

use crate::error::AppResult;

pub fn random_token() -> String {
    let mut buf = [0u8; 32];
    rand::thread_rng().fill_bytes(&mut buf);
    hex::encode(buf)
}

pub fn sha256_hex(s: &str) -> String {
    hex::encode(Sha256::digest(s.as_bytes()))
}

/// Normaliza strings opcionais: trim + vazio vira None.
pub fn clean(v: Option<String>) -> Option<String> {
    v.map(|s| s.trim().to_string()).filter(|s| !s.is_empty())
}

pub fn required(v: &str, field: &str) -> AppResult<String> {
    let t = v.trim();
    if t.is_empty() {
        return Err(crate::error::AppError::bad(format!("Campo obrigatório: {field}")));
    }
    Ok(t.to_string())
}

pub fn normalize_email(e: &str) -> AppResult<String> {
    let e = e.trim().to_lowercase();
    let ok = e.len() <= 254
        && e.split_once('@')
            .map(|(a, b)| !a.is_empty() && b.contains('.') && !b.starts_with('.') && !b.ends_with('.'))
            .unwrap_or(false)
        && !e.contains(char::is_whitespace);
    if !ok {
        return Err(crate::error::AppError::bad("E-mail inválido"));
    }
    Ok(e)
}

/// Gera um slug único para a tabela informada (nome de tabela é sempre constante interna).
pub async fn unique_slug(
    db: &PgPool,
    table: &'static str,
    source: &str,
    exclude: Option<Uuid>,
) -> AppResult<String> {
    let mut base: String = slug::slugify(source).chars().take(90).collect();
    base = base.trim_end_matches('-').to_string();
    if base.is_empty() {
        base = "item".into();
    }
    let sql = format!(
        "SELECT EXISTS(SELECT 1 FROM {table} WHERE slug = $1 AND ($2::uuid IS NULL OR id <> $2))"
    );
    let mut candidate = base.clone();
    let mut n = 2;
    loop {
        let exists: bool = sqlx::query_scalar(&sql)
            .bind(&candidate)
            .bind(exclude)
            .fetch_one(db)
            .await?;
        if !exists {
            return Ok(candidate);
        }
        candidate = format!("{base}-{n}");
        n += 1;
    }
}

pub fn paginate(page: Option<i64>, per_page: Option<i64>, default_per: i64) -> (i64, i64, i64) {
    let per = per_page.unwrap_or(default_per).clamp(1, 100);
    let page = page.unwrap_or(1).max(1);
    (page, per, (page - 1) * per)
}

#[derive(Debug, Serialize)]
pub struct Page<T> {
    pub items: Vec<T>,
    pub total: i64,
    pub page: i64,
    pub per_page: i64,
}
