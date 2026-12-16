use axum::{
    extract::{Path, Query, State},
    http::StatusCode,
    routing::{get, post, put},
    Json, Router,
};
use chrono::{DateTime, NaiveDate, Utc};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sqlx::FromRow;
use uuid::Uuid;

use crate::{
    auth::{AuthUser, Role},
    error::{AppError, AppResult},
    util::{clean, required, unique_slug},
    AppState,
};

#[derive(Debug, Serialize, FromRow, Clone)]
pub struct PersonRow {
    pub id: Uuid,
    pub slug: String,
    pub full_name: String,
    pub photo_url: Option<String>,
    pub headline: Option<String>,
    pub bio: Option<String>,
    pub contact_email: Option<String>,
    pub contact_phone: Option<String>,
    pub show_contact: bool,
    pub linkedin: Option<String>,
    pub instagram: Option<String>,
    pub website: Option<String>,
    pub has_account: bool,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

impl PersonRow {
    /// Remove dados de contato quando a pessoa não autorizou exibição pública.
    pub fn public(mut self) -> Self {
        if !self.show_contact {
            self.contact_email = None;
            self.contact_phone = None;
        }
        self
    }
}

pub const PERSON_SELECT: &str = "SELECT p.id, p.slug, p.full_name, p.photo_url, p.headline, p.bio, p.contact_email,
    p.contact_phone, p.show_contact, p.linkedin, p.instagram, p.website,
    EXISTS(SELECT 1 FROM users u WHERE u.person_id = p.id) AS has_account, p.created_at, p.updated_at
    FROM people p";

#[derive(Debug, Serialize, FromRow)]
pub struct MandateRow {
    pub id: Uuid,
    pub person_id: Uuid,
    pub state_uf: String,
    pub state_name: String,
    pub title: String,
    pub start_date: NaiveDate,
    pub end_date: Option<NaiveDate>,
    pub notes: Option<String>,
    pub person_slug: String,
    pub person_name: String,
    pub person_photo: Option<String>,
    pub person_headline: Option<String>,
    pub person_bio: Option<String>,
    pub person_email: Option<String>,
    pub person_phone: Option<String>,
}

pub const MANDATE_SELECT: &str = "SELECT m.id, m.person_id, m.state_uf, s.name AS state_name, m.title, m.start_date,
    m.end_date, m.notes, p.slug AS person_slug, p.full_name AS person_name, p.photo_url AS person_photo,
    p.headline AS person_headline, p.bio AS person_bio,
    CASE WHEN p.show_contact THEN p.contact_email END AS person_email,
    CASE WHEN p.show_contact THEN p.contact_phone END AS person_phone
    FROM mandates m JOIN people p ON p.id = m.person_id JOIN states s ON s.uf = m.state_uf";

pub fn public() -> Router<AppState> {
    Router::new().route("/people/{slug}", get(public_profile))
}

pub fn admin() -> Router<AppState> {
    Router::new()
        .route("/people", get(list).post(create))
        .route("/people/{id}", get(get_admin).put(update).delete(remove))
        .route("/mandates", post(create_mandate))
        .route("/mandates/{id}", put(update_mandate).delete(delete_mandate))
        .route("/me/profile", get(my_profile).put(update_my_profile))
}

async fn mandates_of(st: &AppState, person: Uuid) -> AppResult<Vec<MandateRow>> {
    Ok(sqlx::query_as(&format!("{MANDATE_SELECT} WHERE m.person_id = $1 ORDER BY m.start_date DESC"))
        .bind(person)
        .fetch_all(&st.db)
        .await?)
}

async fn public_profile(State(st): State<AppState>, Path(slug): Path<String>) -> AppResult<Json<Value>> {
    let person: PersonRow = sqlx::query_as(&format!("{PERSON_SELECT} WHERE p.slug = $1"))
        .bind(slug)
        .fetch_one(&st.db)
        .await?;
    let mandates = mandates_of(&st, person.id).await?;
    // Perfis só são públicos se a pessoa tem (ou teve / terá) alguma representação.
    if mandates.is_empty() {
        return Err(AppError::NotFound);
    }
    let posts: Vec<super::posts::PostRow> = sqlx::query_as(&format!(
        "{} WHERE p.status = 'PUBLISHED' AND u.person_id = $1 ORDER BY p.published_at DESC LIMIT 6",
        super::posts::SELECT_LIST
    ))
    .bind(person.id)
    .fetch_all(&st.db)
    .await?;
    Ok(Json(json!({ "person": person.public(), "mandates": mandates, "posts": posts })))
}

#[derive(Debug, Deserialize)]
pub struct ListQuery {
    pub q: Option<String>,
}

#[derive(Debug, Serialize, FromRow)]
pub struct PersonListRow {
    pub id: Uuid,
    pub slug: String,
    pub full_name: String,
    pub photo_url: Option<String>,
    pub headline: Option<String>,
    pub has_account: bool,
    pub current_mandates: Option<String>,
    pub mandate_count: i64,
}

async fn list(
    State(st): State<AppState>,
    user: AuthUser,
    Query(q): Query<ListQuery>,
) -> AppResult<Json<Vec<PersonListRow>>> {
    user.require(Role::Admin)?;
    let rows: Vec<PersonListRow> = sqlx::query_as(
        "SELECT p.id, p.slug, p.full_name, p.photo_url, p.headline,
                EXISTS(SELECT 1 FROM users u WHERE u.person_id = p.id) AS has_account,
                (SELECT string_agg(m.title || ' · ' || m.state_uf, ', ') FROM mandates m
                  WHERE m.person_id = p.id AND m.start_date <= current_date
                    AND (m.end_date IS NULL OR m.end_date >= current_date)) AS current_mandates,
                (SELECT COUNT(*) FROM mandates m WHERE m.person_id = p.id) AS mandate_count
           FROM people p
          WHERE ($1::text IS NULL OR p.full_name ILIKE '%' || $1 || '%')
          ORDER BY p.full_name",
    )
    .bind(clean(q.q))
    .fetch_all(&st.db)
    .await?;
    Ok(Json(rows))
}

async fn load(st: &AppState, id: Uuid) -> AppResult<PersonRow> {
    Ok(sqlx::query_as(&format!("{PERSON_SELECT} WHERE p.id = $1")).bind(id).fetch_one(&st.db).await?)
}

async fn get_admin(State(st): State<AppState>, user: AuthUser, Path(id): Path<Uuid>) -> AppResult<Json<Value>> {
    if !user.is(Role::Admin) && user.person_id != Some(id) {
        return Err(AppError::Forbidden);
    }
    let person = load(&st, id).await?;
    let mandates = mandates_of(&st, id).await?;
    Ok(Json(json!({ "person": person, "mandates": mandates })))
}

#[derive(Debug, Deserialize)]
pub struct PersonInput {
    pub full_name: String,
    pub photo_url: Option<String>,
    pub headline: Option<String>,
    pub bio: Option<String>,
    pub contact_email: Option<String>,
    pub contact_phone: Option<String>,
    pub show_contact: Option<bool>,
    pub linkedin: Option<String>,
    pub instagram: Option<String>,
    pub website: Option<String>,
}

async fn create(
    State(st): State<AppState>,
    user: AuthUser,
    Json(i): Json<PersonInput>,
) -> AppResult<(StatusCode, Json<PersonRow>)> {
    user.require(Role::Admin)?;
    let name = required(&i.full_name, "nome")?;
    let slug = unique_slug(&st.db, "people", &name, None).await?;
    let id: Uuid = sqlx::query_scalar(
        "INSERT INTO people (slug, full_name, photo_url, headline, bio, contact_email, contact_phone, show_contact, linkedin, instagram, website)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id",
    )
    .bind(slug)
    .bind(name)
    .bind(clean(i.photo_url))
    .bind(clean(i.headline))
    .bind(clean(i.bio))
    .bind(clean(i.contact_email))
    .bind(clean(i.contact_phone))
    .bind(i.show_contact.unwrap_or(true))
    .bind(clean(i.linkedin))
    .bind(clean(i.instagram))
    .bind(clean(i.website))
    .fetch_one(&st.db)
    .await?;
    Ok((StatusCode::CREATED, Json(load(&st, id).await?)))
}

async fn save(st: &AppState, id: Uuid, i: PersonInput) -> AppResult<PersonRow> {
    let current = load(st, id).await?;
    let name = required(&i.full_name, "nome")?;
    let slug = if current.full_name != name {
        unique_slug(&st.db, "people", &name, Some(id)).await?
    } else {
        current.slug
    };
    sqlx::query(
        "UPDATE people SET slug=$2, full_name=$3, photo_url=$4, headline=$5, bio=$6, contact_email=$7, contact_phone=$8,
                show_contact=$9, linkedin=$10, instagram=$11, website=$12, updated_at=now() WHERE id=$1",
    )
    .bind(id)
    .bind(slug)
    .bind(name)
    .bind(clean(i.photo_url))
    .bind(clean(i.headline))
    .bind(clean(i.bio))
    .bind(clean(i.contact_email))
    .bind(clean(i.contact_phone))
    .bind(i.show_contact.unwrap_or(current.show_contact))
    .bind(clean(i.linkedin))
    .bind(clean(i.instagram))
    .bind(clean(i.website))
    .execute(&st.db)
    .await?;
    load(st, id).await
}

async fn update(
    State(st): State<AppState>,
    user: AuthUser,
    Path(id): Path<Uuid>,
    Json(i): Json<PersonInput>,
) -> AppResult<Json<PersonRow>> {
    if !user.is(Role::Admin) && user.person_id != Some(id) {
        return Err(AppError::Forbidden);
    }
    Ok(Json(save(&st, id, i).await?))
}

async fn remove(State(st): State<AppState>, user: AuthUser, Path(id): Path<Uuid>) -> AppResult<StatusCode> {
    user.require(Role::Admin)?;
    let has_account: bool = sqlx::query_scalar("SELECT EXISTS(SELECT 1 FROM users WHERE person_id = $1)")
        .bind(id)
        .fetch_one(&st.db)
        .await?;
    if has_account {
        return Err(AppError::Conflict(
            "Esta pessoa possui conta de acesso. Desative o usuário antes de excluir o perfil.".into(),
        ));
    }
    sqlx::query("DELETE FROM people WHERE id = $1").bind(id).execute(&st.db).await?;
    Ok(StatusCode::NO_CONTENT)
}

async fn my_profile(State(st): State<AppState>, user: AuthUser) -> AppResult<Json<Value>> {
    let id = user.person_id.ok_or(AppError::NotFound)?;
    let person = load(&st, id).await?;
    let mandates = mandates_of(&st, id).await?;
    Ok(Json(json!({ "person": person, "mandates": mandates })))
}

async fn update_my_profile(
    State(st): State<AppState>,
    user: AuthUser,
    Json(i): Json<PersonInput>,
) -> AppResult<Json<PersonRow>> {
    let id = user.person_id.ok_or(AppError::NotFound)?;
    Ok(Json(save(&st, id, i).await?))
}

#[derive(Debug, Deserialize)]
pub struct MandateInput {
    pub person_id: Uuid,
    pub state_uf: String,
    pub title: String,
    pub start_date: NaiveDate,
    pub end_date: Option<NaiveDate>,
    pub notes: Option<String>,
}

fn validate_mandate(i: &MandateInput) -> AppResult<()> {
    required(&i.title, "cargo")?;
    if let Some(end) = i.end_date {
        if end < i.start_date {
            return Err(AppError::bad("A data de término deve ser posterior ao início"));
        }
    }
    Ok(())
}

async fn create_mandate(
    State(st): State<AppState>,
    user: AuthUser,
    Json(i): Json<MandateInput>,
) -> AppResult<StatusCode> {
    user.require(Role::Admin)?;
    validate_mandate(&i)?;
    sqlx::query("INSERT INTO mandates (person_id, state_uf, title, start_date, end_date, notes) VALUES ($1,$2,$3,$4,$5,$6)")
        .bind(i.person_id)
        .bind(i.state_uf.trim().to_uppercase())
        .bind(i.title.trim())
        .bind(i.start_date)
        .bind(i.end_date)
        .bind(clean(i.notes))
        .execute(&st.db)
        .await?;
    Ok(StatusCode::CREATED)
}

async fn update_mandate(
    State(st): State<AppState>,
    user: AuthUser,
    Path(id): Path<Uuid>,
    Json(i): Json<MandateInput>,
) -> AppResult<StatusCode> {
    user.require(Role::Admin)?;
    validate_mandate(&i)?;
    let r = sqlx::query("UPDATE mandates SET state_uf=$2, title=$3, start_date=$4, end_date=$5, notes=$6 WHERE id=$1")
        .bind(id)
        .bind(i.state_uf.trim().to_uppercase())
        .bind(i.title.trim())
        .bind(i.start_date)
        .bind(i.end_date)
        .bind(clean(i.notes))
        .execute(&st.db)
        .await?;
    if r.rows_affected() == 0 {
        return Err(AppError::NotFound);
    }
    Ok(StatusCode::NO_CONTENT)
}

async fn delete_mandate(State(st): State<AppState>, user: AuthUser, Path(id): Path<Uuid>) -> AppResult<StatusCode> {
    user.require(Role::Admin)?;
    sqlx::query("DELETE FROM mandates WHERE id = $1").bind(id).execute(&st.db).await?;
    Ok(StatusCode::NO_CONTENT)
}
