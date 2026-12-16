use axum::{extract::State, routing::get, Json, Router};
use serde::Serialize;
use serde_json::{json, Value};

use super::{library::LibraryRow, posts::PostRow};
use crate::{
    auth::{AuthUser, Role},
    error::{AppError, AppResult},
    AppState,
};

pub fn public() -> Router<AppState> {
    Router::new().route("/site", get(get_site)).route("/home", get(home))
}

pub fn admin() -> Router<AppState> {
    Router::new()
        .route("/site", axum::routing::put(update_site))
        .route("/dashboard", get(dashboard))
}

const ALLOWED_KEYS: &[&str] = &[
    "hero_title", "hero_subtitle", "about", "mission", "contact_email", "instagram", "youtube", "facebook",
];

async fn get_site(State(st): State<AppState>) -> AppResult<Json<Value>> {
    let data: Value = sqlx::query_scalar("SELECT data FROM site_settings WHERE id = 1")
        .fetch_optional(&st.db)
        .await?
        .unwrap_or_else(|| json!({}));
    Ok(Json(data))
}

async fn update_site(State(st): State<AppState>, user: AuthUser, Json(body): Json<Value>) -> AppResult<Json<Value>> {
    user.require(Role::Admin)?;
    let obj = body.as_object().ok_or_else(|| AppError::bad("Formato inválido"))?;
    let mut clean = serde_json::Map::new();
    for (k, v) in obj {
        if ALLOWED_KEYS.contains(&k.as_str()) {
            let s = v.as_str().unwrap_or_default().trim().to_string();
            clean.insert(k.clone(), Value::String(s));
        }
    }
    let data: Value = sqlx::query_scalar(
        "UPDATE site_settings SET data = data || $1, updated_at = now() WHERE id = 1 RETURNING data",
    )
    .bind(Value::Object(clean))
    .fetch_one(&st.db)
    .await?;
    Ok(Json(data))
}

#[derive(Serialize)]
struct Stats {
    states_active: i64,
    representatives: i64,
    library_items: i64,
    posts: i64,
}

async fn stats(st: &AppState) -> AppResult<Stats> {
    let (states_active, representatives): (i64, i64) = sqlx::query_as(
        "SELECT COUNT(DISTINCT state_uf) FILTER (WHERE state_uf <> 'BR'), COUNT(DISTINCT person_id)
           FROM mandates
          WHERE start_date <= current_date AND (end_date IS NULL OR end_date >= current_date)",
    )
    .fetch_one(&st.db)
    .await?;
    let library_items: i64 =
        sqlx::query_scalar("SELECT COUNT(*) FROM library_items WHERE status = 'PUBLISHED'").fetch_one(&st.db).await?;
    let posts: i64 =
        sqlx::query_scalar("SELECT COUNT(*) FROM posts WHERE status = 'PUBLISHED'").fetch_one(&st.db).await?;
    Ok(Stats { states_active, representatives, library_items, posts })
}

async fn home(State(st): State<AppState>) -> AppResult<Json<Value>> {
    let posts: Vec<PostRow> = sqlx::query_as(&format!(
        "{} WHERE p.status = 'PUBLISHED' ORDER BY p.published_at DESC LIMIT 6",
        super::posts::SELECT_LIST
    ))
    .fetch_all(&st.db)
    .await?;
    let events: Vec<PostRow> = sqlx::query_as(&format!(
        "{} WHERE p.status = 'PUBLISHED' AND p.event_at >= now() ORDER BY p.event_at ASC LIMIT 3",
        super::posts::SELECT_LIST
    ))
    .fetch_all(&st.db)
    .await?;
    let library: Vec<LibraryRow> = sqlx::query_as(&format!(
        "{} WHERE l.status = 'PUBLISHED' ORDER BY l.published_at DESC LIMIT 4",
        super::library::SELECT_LIST
    ))
    .fetch_all(&st.db)
    .await?;
    Ok(Json(json!({
        "posts": posts,
        "events": events,
        "library": library,
        "stats": stats(&st).await?,
    })))
}

async fn dashboard(State(st): State<AppState>, user: AuthUser) -> AppResult<Json<Value>> {
    let s = stats(&st).await?;
    let drafts: i64 = sqlx::query_scalar(
        "SELECT (SELECT COUNT(*) FROM posts WHERE status='DRAFT' AND ($1 OR author_id = $2))
              + (SELECT CASE WHEN $1 THEN COUNT(*) ELSE 0 END FROM library_items WHERE status='DRAFT')",
    )
    .bind(user.is(Role::Admin))
    .bind(user.id)
    .fetch_one(&st.db)
    .await?;
    let pending_invites: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM invites WHERE accepted_at IS NULL AND revoked_at IS NULL AND expires_at > now()",
    )
    .fetch_one(&st.db)
    .await?;
    let users: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM users WHERE active").fetch_one(&st.db).await?;
    let states_without: Vec<(String, String)> = sqlx::query_as(
        "SELECT s.uf, s.name FROM states s
          WHERE s.uf <> 'BR' AND NOT EXISTS (
            SELECT 1 FROM mandates m WHERE m.state_uf = s.uf
               AND m.start_date <= current_date AND (m.end_date IS NULL OR m.end_date >= current_date))
          ORDER BY s.name",
    )
    .fetch_all(&st.db)
    .await?;
    let recent: Vec<PostRow> = sqlx::query_as(&format!(
        "{} WHERE ($1 OR p.author_id = $2) ORDER BY p.updated_at DESC LIMIT 5",
        super::posts::SELECT_LIST
    ))
    .bind(user.is(Role::Admin))
    .bind(user.id)
    .fetch_all(&st.db)
    .await?;
    Ok(Json(json!({
        "stats": s,
        "drafts": drafts,
        "pending_invites": pending_invites,
        "users": users,
        "states_without_rep": states_without.into_iter().map(|(uf, name)| json!({"uf": uf, "name": name})).collect::<Vec<_>>(),
        "recent_posts": recent,
    })))
}
