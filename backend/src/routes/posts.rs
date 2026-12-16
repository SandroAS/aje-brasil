use axum::{
    extract::{Path, Query, State},
    http::StatusCode,
    routing::get,
    Json, Router,
};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sqlx::{FromRow, Postgres, QueryBuilder};
use uuid::Uuid;

use crate::{
    auth::{AuthUser, Role},
    error::{AppError, AppResult},
    util::{clean, paginate, required, unique_slug, Page},
    AppState,
};

pub const KINDS: &[&str] = &["NOTICIA", "EVENTO", "PALESTRA", "ARTIGO", "COMUNICADO"];

const COLS: &str = "p.id, p.slug, p.title, p.excerpt, p.cover_url, p.kind, p.state_uf, s.name AS state_name,
    p.video_url, p.event_at, p.event_location, p.status, p.author_id, pe.full_name AS author_name,
    pe.slug AS author_slug, p.published_at, p.created_at, p.updated_at";
const FROM: &str = " FROM posts p
    LEFT JOIN states s ON s.uf = p.state_uf
    LEFT JOIN users u ON u.id = p.author_id
    LEFT JOIN people pe ON pe.id = u.person_id";

pub const SELECT_LIST: &str = "SELECT p.id, p.slug, p.title, p.excerpt, ''::text AS body, p.cover_url, p.kind, p.state_uf, s.name AS state_name,
    p.video_url, p.event_at, p.event_location, p.status, p.author_id, pe.full_name AS author_name,
    pe.slug AS author_slug, p.published_at, p.created_at, p.updated_at
    FROM posts p
    LEFT JOIN states s ON s.uf = p.state_uf
    LEFT JOIN users u ON u.id = p.author_id
    LEFT JOIN people pe ON pe.id = u.person_id";

#[derive(Debug, Serialize, FromRow)]
pub struct PostRow {
    pub id: Uuid,
    pub slug: String,
    pub title: String,
    pub excerpt: Option<String>,
    pub body: String,
    pub cover_url: Option<String>,
    pub kind: String,
    pub state_uf: Option<String>,
    pub state_name: Option<String>,
    pub video_url: Option<String>,
    pub event_at: Option<DateTime<Utc>>,
    pub event_location: Option<String>,
    pub status: String,
    pub author_id: Option<Uuid>,
    pub author_name: Option<String>,
    pub author_slug: Option<String>,
    pub published_at: Option<DateTime<Utc>>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

fn select_full() -> String {
    format!("SELECT {COLS}, p.body {FROM}")
}

pub fn public() -> Router<AppState> {
    Router::new()
        .route("/posts", get(list_public))
        .route("/posts/{slug}", get(get_public))
}

pub fn admin() -> Router<AppState> {
    Router::new()
        .route("/posts", get(list_admin).post(create))
        .route("/posts/{id}", get(get_admin).put(update).delete(remove))
}

#[derive(Debug, Deserialize)]
pub struct ListQuery {
    pub q: Option<String>,
    pub kind: Option<String>,
    pub state: Option<String>,
    pub status: Option<String>,
    pub upcoming: Option<bool>,
    pub page: Option<i64>,
    pub per_page: Option<i64>,
}

fn push_filters(qb: &mut QueryBuilder<'_, Postgres>, f: &ListQuery, public: bool, author: Option<Uuid>) {
    qb.push(" WHERE TRUE");
    if public {
        qb.push(" AND p.status = 'PUBLISHED'");
    } else if let Some(s) = clean(f.status.clone()) {
        qb.push(" AND p.status = ").push_bind(s);
    }
    if let Some(a) = author {
        qb.push(" AND p.author_id = ").push_bind(a);
    }
    if let Some(k) = clean(f.kind.clone()) {
        qb.push(" AND p.kind = ").push_bind(k.to_uppercase());
    }
    if let Some(s) = clean(f.state.clone()) {
        qb.push(" AND p.state_uf = ").push_bind(s.to_uppercase());
    }
    if f.upcoming.unwrap_or(false) {
        qb.push(" AND p.event_at >= now()");
    }
    if let Some(q) = clean(f.q.clone()) {
        qb.push(" AND (p.search @@ websearch_to_tsquery('portuguese', ")
            .push_bind(q.clone())
            .push(") OR p.title ILIKE ")
            .push_bind(format!("%{}%", q.replace('%', "\\%").replace('_', "\\_")))
            .push(")");
    }
}

async fn list(st: &AppState, f: ListQuery, public: bool, author: Option<Uuid>) -> AppResult<Page<PostRow>> {
    let (page, per, off) = paginate(f.page, f.per_page, 12);

    let mut cq = QueryBuilder::<Postgres>::new(format!("SELECT COUNT(*) {FROM}"));
    push_filters(&mut cq, &f, public, author);
    let total: i64 = cq.build_query_scalar().fetch_one(&st.db).await?;

    let mut qb = QueryBuilder::<Postgres>::new(format!("SELECT {COLS}, ''::text AS body {FROM}"));
    push_filters(&mut qb, &f, public, author);
    if public && f.upcoming.unwrap_or(false) {
        qb.push(" ORDER BY p.event_at ASC");
    } else if public {
        qb.push(" ORDER BY p.published_at DESC NULLS LAST");
    } else {
        qb.push(" ORDER BY p.updated_at DESC");
    }
    qb.push(" LIMIT ").push_bind(per).push(" OFFSET ").push_bind(off);
    let items: Vec<PostRow> = qb.build_query_as().fetch_all(&st.db).await?;
    Ok(Page { items, total, page, per_page: per })
}

async fn list_public(State(st): State<AppState>, Query(f): Query<ListQuery>) -> AppResult<Json<Page<PostRow>>> {
    Ok(Json(list(&st, f, true, None).await?))
}

async fn get_public(State(st): State<AppState>, Path(slug): Path<String>) -> AppResult<Json<PostRow>> {
    let row: PostRow = sqlx::query_as(&format!("{} WHERE p.slug = $1 AND p.status = 'PUBLISHED'", select_full()))
        .bind(slug)
        .fetch_one(&st.db)
        .await?;
    Ok(Json(row))
}

async fn list_admin(
    State(st): State<AppState>,
    user: AuthUser,
    Query(f): Query<ListQuery>,
) -> AppResult<Json<Page<PostRow>>> {
    let author = (!user.is(Role::Admin)).then_some(user.id);
    Ok(Json(list(&st, f, false, author).await?))
}

async fn load(st: &AppState, id: Uuid) -> AppResult<PostRow> {
    Ok(sqlx::query_as(&format!("{} WHERE p.id = $1", select_full())).bind(id).fetch_one(&st.db).await?)
}

fn can_edit(user: &AuthUser, post: &PostRow) -> AppResult<()> {
    if user.is(Role::Admin) || post.author_id == Some(user.id) {
        Ok(())
    } else {
        Err(AppError::Forbidden)
    }
}

async fn get_admin(State(st): State<AppState>, user: AuthUser, Path(id): Path<Uuid>) -> AppResult<Json<PostRow>> {
    let post = load(&st, id).await?;
    can_edit(&user, &post)?;
    Ok(Json(post))
}

#[derive(Debug, Deserialize)]
pub struct PostInput {
    pub title: String,
    pub excerpt: Option<String>,
    pub body: Option<String>,
    pub cover_url: Option<String>,
    pub kind: String,
    pub state_uf: Option<String>,
    pub video_url: Option<String>,
    pub event_at: Option<DateTime<Utc>>,
    pub event_location: Option<String>,
    pub status: String,
}

struct Valid {
    title: String,
    excerpt: Option<String>,
    body: String,
    cover_url: Option<String>,
    kind: String,
    state_uf: Option<String>,
    video_url: Option<String>,
    event_at: Option<DateTime<Utc>>,
    event_location: Option<String>,
    status: String,
}

fn validate(i: PostInput) -> AppResult<Valid> {
    let kind = i.kind.trim().to_uppercase();
    if !KINDS.contains(&kind.as_str()) {
        return Err(AppError::bad("Tipo de publicação inválido"));
    }
    let status = i.status.trim().to_uppercase();
    if status != "DRAFT" && status != "PUBLISHED" {
        return Err(AppError::bad("Status inválido"));
    }
    Ok(Valid {
        title: required(&i.title, "título")?,
        excerpt: clean(i.excerpt),
        body: i.body.unwrap_or_default(),
        cover_url: clean(i.cover_url),
        kind,
        state_uf: clean(i.state_uf).map(|s| s.to_uppercase()),
        video_url: clean(i.video_url),
        event_at: i.event_at,
        event_location: clean(i.event_location),
        status,
    })
}

async fn create(
    State(st): State<AppState>,
    user: AuthUser,
    Json(input): Json<PostInput>,
) -> AppResult<(StatusCode, Json<PostRow>)> {
    let v = validate(input)?;
    let slug = unique_slug(&st.db, "posts", &v.title, None).await?;
    let id: Uuid = sqlx::query_scalar(
        "INSERT INTO posts (slug, title, excerpt, body, cover_url, kind, state_uf, video_url, event_at, event_location, status, author_id, published_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12, CASE WHEN $11 = 'PUBLISHED' THEN now() END)
         RETURNING id",
    )
    .bind(slug)
    .bind(v.title)
    .bind(v.excerpt)
    .bind(v.body)
    .bind(v.cover_url)
    .bind(v.kind)
    .bind(v.state_uf)
    .bind(v.video_url)
    .bind(v.event_at)
    .bind(v.event_location)
    .bind(v.status)
    .bind(user.id)
    .fetch_one(&st.db)
    .await?;
    Ok((StatusCode::CREATED, Json(load(&st, id).await?)))
}

async fn update(
    State(st): State<AppState>,
    user: AuthUser,
    Path(id): Path<Uuid>,
    Json(input): Json<PostInput>,
) -> AppResult<Json<PostRow>> {
    let current = load(&st, id).await?;
    can_edit(&user, &current)?;
    let v = validate(input)?;
    let slug = if current.title != v.title {
        unique_slug(&st.db, "posts", &v.title, Some(id)).await?
    } else {
        current.slug
    };
    sqlx::query(
        "UPDATE posts SET slug=$2, title=$3, excerpt=$4, body=$5, cover_url=$6, kind=$7, state_uf=$8, video_url=$9,
                event_at=$10, event_location=$11, status=$12,
                published_at = CASE WHEN $12 = 'PUBLISHED' THEN COALESCE(published_at, now()) ELSE published_at END,
                updated_at = now()
          WHERE id = $1",
    )
    .bind(id)
    .bind(slug)
    .bind(v.title)
    .bind(v.excerpt)
    .bind(v.body)
    .bind(v.cover_url)
    .bind(v.kind)
    .bind(v.state_uf)
    .bind(v.video_url)
    .bind(v.event_at)
    .bind(v.event_location)
    .bind(v.status)
    .execute(&st.db)
    .await?;
    Ok(Json(load(&st, id).await?))
}

async fn remove(State(st): State<AppState>, user: AuthUser, Path(id): Path<Uuid>) -> AppResult<StatusCode> {
    let current = load(&st, id).await?;
    can_edit(&user, &current)?;
    sqlx::query("DELETE FROM posts WHERE id = $1").bind(id).execute(&st.db).await?;
    Ok(StatusCode::NO_CONTENT)
}
