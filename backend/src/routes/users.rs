use axum::{
    extract::{Path, State},
    http::StatusCode,
    routing::{get, post, put},
    Json, Router,
};
use axum_extra::extract::CookieJar;
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sqlx::FromRow;
use uuid::Uuid;

use crate::{
    auth::{create_session, hash_password, session_cookie, validate_password, AuthUser, Role},
    error::{AppError, AppResult},
    mail::invite_email,
    util::{clean, normalize_email, random_token, required, sha256_hex, unique_slug},
    AppState,
};

pub fn public() -> Router<AppState> {
    Router::new()
        .route("/invites/{token}", get(check_invite))
        .route("/invites/{token}/accept", post(accept_invite))
}

pub fn admin() -> Router<AppState> {
    Router::new()
        .route("/users", get(list_users))
        .route("/users/{id}", put(update_user))
        .route("/invites", get(list_invites).post(create_invite))
        .route("/invites/{id}", axum::routing::delete(revoke_invite))
        .route("/invites/{id}/resend", post(resend_invite))
}

fn role_label(r: &str) -> &'static str {
    match r {
        "SUPER_ADMIN" => "Super administrador(a)",
        "ADMIN" => "Administrador(a)",
        _ => "Representante / membro",
    }
}

// ---------- usuários ----------

#[derive(Debug, Serialize, FromRow)]
struct UserRow {
    id: Uuid,
    email: String,
    role: String,
    active: bool,
    person_id: Option<Uuid>,
    person_name: Option<String>,
    person_photo: Option<String>,
    last_login_at: Option<DateTime<Utc>>,
    created_at: DateTime<Utc>,
}

async fn list_users(State(st): State<AppState>, user: AuthUser) -> AppResult<Json<Vec<UserRow>>> {
    user.require(Role::SuperAdmin)?;
    let rows: Vec<UserRow> = sqlx::query_as(
        "SELECT u.id, u.email, u.role, u.active, u.person_id, p.full_name AS person_name, p.photo_url AS person_photo,
                u.last_login_at, u.created_at
           FROM users u LEFT JOIN people p ON p.id = u.person_id
          ORDER BY u.active DESC, p.full_name NULLS LAST, u.email",
    )
    .fetch_all(&st.db)
    .await?;
    Ok(Json(rows))
}

#[derive(Deserialize)]
struct UserUpdate {
    role: Option<Role>,
    active: Option<bool>,
}

async fn update_user(
    State(st): State<AppState>,
    user: AuthUser,
    Path(id): Path<Uuid>,
    Json(i): Json<UserUpdate>,
) -> AppResult<StatusCode> {
    user.require(Role::SuperAdmin)?;
    if id == user.id {
        return Err(AppError::bad("Você não pode alterar o seu próprio acesso"));
    }
    let r = sqlx::query(
        "UPDATE users SET role = COALESCE($2, role), active = COALESCE($3, active) WHERE id = $1",
    )
    .bind(id)
    .bind(i.role.map(|r| r.as_str()))
    .bind(i.active)
    .execute(&st.db)
    .await?;
    if r.rows_affected() == 0 {
        return Err(AppError::NotFound);
    }
    if i.active == Some(false) {
        sqlx::query("DELETE FROM sessions WHERE user_id = $1").bind(id).execute(&st.db).await?;
    }
    Ok(StatusCode::NO_CONTENT)
}

// ---------- convites ----------

#[derive(Debug, Serialize, FromRow)]
struct InviteRow {
    id: Uuid,
    email: String,
    role: String,
    state_uf: Option<String>,
    state_name: Option<String>,
    mandate_title: Option<String>,
    person_id: Option<Uuid>,
    person_name: Option<String>,
    message: Option<String>,
    invited_by_email: Option<String>,
    expires_at: DateTime<Utc>,
    accepted_at: Option<DateTime<Utc>>,
    revoked_at: Option<DateTime<Utc>>,
    created_at: DateTime<Utc>,
    status: String,
}

const INVITE_SELECT: &str = "SELECT i.id, i.email, i.role, i.state_uf, s.name AS state_name, i.mandate_title,
    i.person_id, p.full_name AS person_name, i.message, u.email AS invited_by_email, i.expires_at, i.accepted_at,
    i.revoked_at, i.created_at,
    CASE WHEN i.accepted_at IS NOT NULL THEN 'ACCEPTED'
         WHEN i.revoked_at IS NOT NULL THEN 'REVOKED'
         WHEN i.expires_at < now() THEN 'EXPIRED'
         ELSE 'PENDING' END AS status
    FROM invites i
    LEFT JOIN states s ON s.uf = i.state_uf
    LEFT JOIN people p ON p.id = i.person_id
    LEFT JOIN users u ON u.id = i.invited_by";

async fn list_invites(State(st): State<AppState>, user: AuthUser) -> AppResult<Json<Vec<InviteRow>>> {
    user.require(Role::SuperAdmin)?;
    let rows: Vec<InviteRow> = sqlx::query_as(&format!("{INVITE_SELECT} ORDER BY i.created_at DESC LIMIT 200"))
        .fetch_all(&st.db)
        .await?;
    Ok(Json(rows))
}

#[derive(Deserialize)]
struct InviteInput {
    email: String,
    role: Role,
    person_id: Option<Uuid>,
    state_uf: Option<String>,
    mandate_title: Option<String>,
    message: Option<String>,
}

async fn send_invite_mail(st: &AppState, inviter: &AuthUser, id: Uuid, token: &str) -> AppResult<(String, bool)> {
    let link = format!("{}/convite/{}", st.cfg.public_url, token);
    let (email, role, message): (String, String, Option<String>) =
        sqlx::query_as("SELECT email, role, message FROM invites WHERE id = $1").bind(id).fetch_one(&st.db).await?;
    let inviter_name: String = sqlx::query_scalar(
        "SELECT COALESCE(p.full_name, u.email) FROM users u LEFT JOIN people p ON p.id = u.person_id WHERE u.id = $1",
    )
    .bind(inviter.id)
    .fetch_one(&st.db)
    .await?;
    let mut sent = false;
    if st.mailer.enabled() {
        let (text, html) = invite_email(&link, role_label(&role), &inviter_name, message.as_deref());
        match st.mailer.send(&email, "Convite para o portal AJE-Brasil", text, html).await {
            Ok(()) => sent = true,
            Err(e) => tracing::error!(error = ?e, %email, "falha ao enviar convite"),
        }
    }
    Ok((link, sent))
}

async fn create_invite(
    State(st): State<AppState>,
    user: AuthUser,
    Json(i): Json<InviteInput>,
) -> AppResult<(StatusCode, Json<Value>)> {
    user.require(Role::SuperAdmin)?;
    let email = normalize_email(&i.email)?;
    let exists: bool = sqlx::query_scalar("SELECT EXISTS(SELECT 1 FROM users WHERE lower(email) = $1)")
        .bind(&email)
        .fetch_one(&st.db)
        .await?;
    if exists {
        return Err(AppError::Conflict("Já existe um usuário com este e-mail".into()));
    }
    if let Some(pid) = i.person_id {
        let linked: bool = sqlx::query_scalar("SELECT EXISTS(SELECT 1 FROM users WHERE person_id = $1)")
            .bind(pid)
            .fetch_one(&st.db)
            .await?;
        if linked {
            return Err(AppError::Conflict("Esta pessoa já possui uma conta de acesso".into()));
        }
    }
    let state_uf = clean(i.state_uf).map(|s| s.to_uppercase());
    let mandate_title = clean(i.mandate_title);
    if state_uf.is_some() != mandate_title.is_some() {
        return Err(AppError::bad("Para vincular uma representação informe o estado e o cargo"));
    }
    // revoga convites pendentes anteriores para o mesmo e-mail
    sqlx::query("UPDATE invites SET revoked_at = now() WHERE lower(email) = $1 AND accepted_at IS NULL AND revoked_at IS NULL")
        .bind(&email)
        .execute(&st.db)
        .await?;
    let token = random_token();
    let id: Uuid = sqlx::query_scalar(
        "INSERT INTO invites (email, role, token_hash, invited_by, person_id, state_uf, mandate_title, message, expires_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8, now() + make_interval(days => $9)) RETURNING id",
    )
    .bind(&email)
    .bind(i.role.as_str())
    .bind(sha256_hex(&token))
    .bind(user.id)
    .bind(i.person_id)
    .bind(state_uf)
    .bind(mandate_title)
    .bind(clean(i.message))
    .bind(st.cfg.invite_days as i32)
    .fetch_one(&st.db)
    .await?;
    let (link, email_sent) = send_invite_mail(&st, &user, id, &token).await?;
    Ok((StatusCode::CREATED, Json(json!({ "id": id, "link": link, "email_sent": email_sent }))))
}

async fn resend_invite(State(st): State<AppState>, user: AuthUser, Path(id): Path<Uuid>) -> AppResult<Json<Value>> {
    user.require(Role::SuperAdmin)?;
    let token = random_token();
    let r = sqlx::query(
        "UPDATE invites SET token_hash = $2, expires_at = now() + make_interval(days => $3), revoked_at = NULL
          WHERE id = $1 AND accepted_at IS NULL",
    )
    .bind(id)
    .bind(sha256_hex(&token))
    .bind(st.cfg.invite_days as i32)
    .execute(&st.db)
    .await?;
    if r.rows_affected() == 0 {
        return Err(AppError::NotFound);
    }
    let (link, email_sent) = send_invite_mail(&st, &user, id, &token).await?;
    Ok(Json(json!({ "id": id, "link": link, "email_sent": email_sent })))
}

async fn revoke_invite(State(st): State<AppState>, user: AuthUser, Path(id): Path<Uuid>) -> AppResult<StatusCode> {
    user.require(Role::SuperAdmin)?;
    sqlx::query("UPDATE invites SET revoked_at = now() WHERE id = $1 AND accepted_at IS NULL")
        .bind(id)
        .execute(&st.db)
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

async fn find_valid_invite(st: &AppState, token: &str) -> AppResult<InviteRow> {
    let row: InviteRow = sqlx::query_as(&format!("{INVITE_SELECT} WHERE i.token_hash = $1"))
        .bind(sha256_hex(token))
        .fetch_optional(&st.db)
        .await?
        .ok_or(AppError::NotFound)?;
    match row.status.as_str() {
        "PENDING" => Ok(row),
        "ACCEPTED" => Err(AppError::Gone("Este convite já foi utilizado".into())),
        "REVOKED" => Err(AppError::Gone("Este convite foi cancelado".into())),
        _ => Err(AppError::Gone("Este convite expirou. Peça um novo convite ao administrador.".into())),
    }
}

async fn check_invite(State(st): State<AppState>, Path(token): Path<String>) -> AppResult<Json<Value>> {
    let inv = find_valid_invite(&st, &token).await?;
    Ok(Json(json!({
        "email": inv.email,
        "role": inv.role,
        "role_label": role_label(&inv.role),
        "person_name": inv.person_name,
        "state_name": inv.state_name,
        "mandate_title": inv.mandate_title,
        "message": inv.message,
        "expires_at": inv.expires_at,
    })))
}

#[derive(Deserialize)]
struct AcceptInput {
    full_name: String,
    password: String,
}

async fn accept_invite(
    State(st): State<AppState>,
    jar: CookieJar,
    Path(token): Path<String>,
    Json(i): Json<AcceptInput>,
) -> AppResult<(CookieJar, Json<Value>)> {
    validate_password(&i.password)?;
    let full_name = required(&i.full_name, "nome completo")?;
    let inv = find_valid_invite(&st, &token).await?;
    let hash = hash_password(i.password).await?;

    let mut tx = st.db.begin().await?;
    // trava o convite para evitar uso duplo concorrente
    let still_pending: bool = sqlx::query_scalar(
        "SELECT accepted_at IS NULL FROM invites WHERE id = $1 FOR UPDATE",
    )
    .bind(inv.id)
    .fetch_one(&mut *tx)
    .await?;
    if !still_pending {
        return Err(AppError::Gone("Este convite já foi utilizado".into()));
    }
    let person_id = match inv.person_id {
        Some(pid) => pid,
        None => {
            let slug = unique_slug(&st.db, "people", &full_name, None).await?;
            sqlx::query_scalar(
                "INSERT INTO people (slug, full_name, contact_email) VALUES ($1, $2, $3) RETURNING id",
            )
            .bind(slug)
            .bind(&full_name)
            .bind(&inv.email)
            .fetch_one(&mut *tx)
            .await?
        }
    };
    let user_id: Uuid = sqlx::query_scalar(
        "INSERT INTO users (email, password_hash, role, person_id) VALUES ($1,$2,$3,$4) RETURNING id",
    )
    .bind(&inv.email)
    .bind(hash)
    .bind(&inv.role)
    .bind(person_id)
    .fetch_one(&mut *tx)
    .await?;
    if let (Some(uf), Some(title)) = (&inv.state_uf, &inv.mandate_title) {
        sqlx::query(
            "INSERT INTO mandates (person_id, state_uf, title, start_date)
             SELECT $1, $2, $3, current_date
              WHERE NOT EXISTS (SELECT 1 FROM mandates WHERE person_id = $1 AND state_uf = $2
                                   AND (end_date IS NULL OR end_date >= current_date))",
        )
        .bind(person_id)
        .bind(uf)
        .bind(title)
        .execute(&mut *tx)
        .await?;
    }
    sqlx::query("UPDATE invites SET accepted_at = now() WHERE id = $1")
        .bind(inv.id)
        .execute(&mut *tx)
        .await?;
    tx.commit().await?;

    let token = create_session(&st.db, user_id, st.cfg.session_days).await?;
    let me = super::account::me_json(&st, user_id).await?;
    Ok((jar.add(session_cookie(token, &st.cfg)), Json(me)))
}
