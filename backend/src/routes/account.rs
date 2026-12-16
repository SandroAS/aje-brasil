use axum::{
    extract::State,
    http::StatusCode,
    routing::{get, post, put},
    Json, Router,
};
use axum_extra::extract::CookieJar;
use serde::Deserialize;
use serde_json::{json, Value};
use uuid::Uuid;

use crate::{
    auth::{
        clear_cookie, create_session, hash_password, session_cookie, validate_password, verify_password, AuthUser,
        SESSION_COOKIE,
    },
    error::{AppError, AppResult},
    util::sha256_hex,
    AppState,
};

pub fn public() -> Router<AppState> {
    Router::new()
        .route("/auth/login", post(login))
        .route("/auth/logout", post(logout))
        .route("/auth/me", get(me))
}

pub fn admin() -> Router<AppState> {
    Router::new().route("/me/password", put(change_password))
}

#[derive(Deserialize)]
struct LoginInput {
    email: String,
    password: String,
}

async fn login(State(st): State<AppState>, jar: CookieJar, Json(i): Json<LoginInput>) -> AppResult<(CookieJar, Json<Value>)> {
    let email = i.email.trim().to_lowercase();
    let row: Option<(Uuid, String, bool)> =
        sqlx::query_as("SELECT id, password_hash, active FROM users WHERE lower(email) = $1")
            .bind(&email)
            .fetch_optional(&st.db)
            .await?;
    let (id, hash, active) = match row {
        Some(r) => r,
        None => {
            // equaliza o tempo de resposta para não revelar quais e-mails existem
            let _ = hash_password(i.password).await;
            return Err(AppError::bad("E-mail ou senha inválidos"));
        }
    };
    if !verify_password(i.password, hash).await || !active {
        return Err(AppError::bad("E-mail ou senha inválidos"));
    }
    let token = create_session(&st.db, id, st.cfg.session_days).await?;
    let jar = jar.add(session_cookie(token, &st.cfg));
    let me = me_json(&st, id).await?;
    Ok((jar, Json(me)))
}

async fn logout(State(st): State<AppState>, jar: CookieJar) -> AppResult<(CookieJar, StatusCode)> {
    if let Some(c) = jar.get(SESSION_COOKIE) {
        sqlx::query("DELETE FROM sessions WHERE token_hash = $1")
            .bind(sha256_hex(c.value()))
            .execute(&st.db)
            .await?;
    }
    Ok((jar.add(clear_cookie()), StatusCode::NO_CONTENT))
}

pub async fn me_json(st: &AppState, user_id: Uuid) -> AppResult<Value> {
    let (id, email, role, person_id, full_name, photo, slug): (
        Uuid,
        String,
        String,
        Option<Uuid>,
        Option<String>,
        Option<String>,
        Option<String>,
    ) = sqlx::query_as(
        "SELECT u.id, u.email, u.role, u.person_id, p.full_name, p.photo_url, p.slug
           FROM users u LEFT JOIN people p ON p.id = u.person_id WHERE u.id = $1",
    )
    .bind(user_id)
    .fetch_one(&st.db)
    .await?;
    Ok(json!({
        "id": id, "email": email, "role": role, "person_id": person_id,
        "name": full_name.unwrap_or_else(|| email.clone()), "photo_url": photo, "person_slug": slug,
    }))
}

async fn me(State(st): State<AppState>, user: AuthUser) -> AppResult<Json<Value>> {
    Ok(Json(me_json(&st, user.id).await?))
}

#[derive(Deserialize)]
struct PasswordInput {
    current_password: String,
    new_password: String,
}

async fn change_password(
    State(st): State<AppState>,
    user: AuthUser,
    jar: CookieJar,
    Json(i): Json<PasswordInput>,
) -> AppResult<StatusCode> {
    validate_password(&i.new_password)?;
    let hash: String = sqlx::query_scalar("SELECT password_hash FROM users WHERE id = $1")
        .bind(user.id)
        .fetch_one(&st.db)
        .await?;
    if !verify_password(i.current_password, hash).await {
        return Err(AppError::bad("Senha atual incorreta"));
    }
    let new_hash = hash_password(i.new_password).await?;
    sqlx::query("UPDATE users SET password_hash = $2 WHERE id = $1")
        .bind(user.id)
        .bind(new_hash)
        .execute(&st.db)
        .await?;
    // encerra as outras sessões
    let current = jar.get(SESSION_COOKIE).map(|c| sha256_hex(c.value())).unwrap_or_default();
    sqlx::query("DELETE FROM sessions WHERE user_id = $1 AND token_hash <> $2")
        .bind(user.id)
        .bind(current)
        .execute(&st.db)
        .await?;
    Ok(StatusCode::NO_CONTENT)
}
