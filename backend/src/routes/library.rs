use axum::{
    extract::{Path, Query, State},
    http::StatusCode,
    routing::{get, put},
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

pub const KINDS: &[&str] = &["TEXTO", "LEGISLACAO", "PERGUNTA", "VIDEO", "DOCUMENTO"];

const COLS: &str = "l.id, l.slug, l.title, l.kind, l.category_id, c.name AS category_name, c.slug AS category_slug,
    l.summary, l.legal_reference, l.file_url, l.file_name, l.video_url, l.tags, l.status,
    l.published_at, l.created_at, l.updated_at";
const FROM: &str = " FROM library_items l LEFT JOIN categories c ON c.id = l.category_id";

pub const SELECT_LIST: &str = "SELECT l.id, l.slug, l.title, l.kind, l.category_id, c.name AS category_name, c.slug AS category_slug,
    l.summary, ''::text AS body, l.legal_reference, l.file_url, l.file_name, l.video_url, l.tags, l.status,
    l.published_at, l.created_at, l.updated_at
    FROM library_items l LEFT JOIN categories c ON c.id = l.category_id";

#[derive(Debug, Serialize, FromRow)]
pub struct LibraryRow {
    pub id: Uuid,
    pub slug: String,
    pub title: String,
    pub kind: String,
    pub category_id: Option<Uuid>,
    pub category_name: Option<String>,
    pub category_slug: Option<String>,
    pub summary: Option<String>,
    pub body: String,
    pub legal_reference: Option<String>,
    pub file_url: Option<String>,
    pub file_name: Option<String>,
    pub video_url: Option<String>,
    pub tags: Vec<String>,
    pub status: String,
    pub published_at: Option<DateTime<Utc>>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Serialize, FromRow)]
pub struct CategoryRow {
    pub id: Uuid,
    pub name: String,
    pub slug: String,
    pub description: Option<String>,
    pub sort_order: i32,
    pub item_count: i64,
}

pub fn public() -> Router<AppState> {
    Router::new()
        .route("/library", get(list_public))
        .route("/library/categories", get(categories))
        .route("/library/tags", get(tags))
        .route("/library/{slug}", get(get_public))
}

pub fn admin() -> Router<AppState> {
    Router::new()
        .route("/library", get(list_admin).post(create))
        .route("/library/{id}", get(get_admin).put(update).delete(remove))
        .route("/categories", axum::routing::post(create_category))
        .route("/categories/{id}", put(update_category).delete(delete_category))
}

#[derive(Debug, Deserialize)]
pub struct ListQuery {
    pub q: Option<String>,
    pub kind: Option<String>,
    pub category: Option<String>,
    pub tag: Option<String>,
    pub status: Option<String>,
    pub page: Option<i64>,
    pub per_page: Option<i64>,
}

fn push_filters(qb: &mut QueryBuilder<'_, Postgres>, f: &ListQuery, public: bool) {
    qb.push(" WHERE TRUE");
    if public {
        qb.push(" AND l.status = 'PUBLISHED'");
    } else if let Some(s) = clean(f.status.clone()) {
        qb.push(" AND l.status = ").push_bind(s);
    }
    if let Some(k) = clean(f.kind.clone()) {
        qb.push(" AND l.kind = ").push_bind(k.to_uppercase());
    }
    if let Some(c) = clean(f.category.clone()) {
        qb.push(" AND c.slug = ").push_bind(c);
    }
    if let Some(t) = clean(f.tag.clone()) {
        qb.push(" AND ").push_bind(t.to_lowercase()).push(" = ANY(l.tags)");
    }
    if let Some(q) = clean(f.q.clone()) {
        let like = format!("%{}%", q.replace('%', "\\%").replace('_', "\\_"));
        qb.push(" AND (l.search @@ websearch_to_tsquery('portuguese', ")
            .push_bind(q)
            .push(") OR l.title ILIKE ")
            .push_bind(like.clone())
            .push(" OR l.legal_reference ILIKE ")
            .push_bind(like)
            .push(")");
    }
}

async fn list(st: &AppState, f: ListQuery, public: bool) -> AppResult<Page<LibraryRow>> {
    let (page, per, off) = paginate(f.page, f.per_page, 12);
    let mut cq = QueryBuilder::<Postgres>::new(format!("SELECT COUNT(*) {FROM}"));
    push_filters(&mut cq, &f, public);
    let total: i64 = cq.build_query_scalar().fetch_one(&st.db).await?;

    let mut qb = QueryBuilder::<Postgres>::new(format!("SELECT {COLS}, ''::text AS body {FROM}"));
    push_filters(&mut qb, &f, public);
    if let (true, Some(q)) = (public, clean(f.q.clone())) {
        qb.push(" ORDER BY ts_rank(l.search, websearch_to_tsquery('portuguese', ")
            .push_bind(q)
            .push(")) DESC, l.published_at DESC");
    } else if public {
        qb.push(" ORDER BY l.published_at DESC NULLS LAST");
    } else {
        qb.push(" ORDER BY l.updated_at DESC");
    }
    qb.push(" LIMIT ").push_bind(per).push(" OFFSET ").push_bind(off);
    let items: Vec<LibraryRow> = qb.build_query_as().fetch_all(&st.db).await?;
    Ok(Page { items, total, page, per_page: per })
}

async fn list_public(State(st): State<AppState>, Query(f): Query<ListQuery>) -> AppResult<Json<Page<LibraryRow>>> {
    Ok(Json(list(&st, f, true).await?))
}

async fn list_admin(
    State(st): State<AppState>,
    user: AuthUser,
    Query(f): Query<ListQuery>,
) -> AppResult<Json<Page<LibraryRow>>> {
    user.require(Role::Admin)?;
    Ok(Json(list(&st, f, false).await?))
}

#[derive(Serialize)]
struct Detail {
    #[serde(flatten)]
    item: LibraryRow,
    related: Vec<LibraryRow>,
}

async fn get_public(State(st): State<AppState>, Path(slug): Path<String>) -> AppResult<Json<Detail>> {
    let item: LibraryRow = sqlx::query_as(&format!("SELECT {COLS}, l.body {FROM} WHERE l.slug = $1 AND l.status = 'PUBLISHED'"))
        .bind(slug)
        .fetch_one(&st.db)
        .await?;
    let related: Vec<LibraryRow> = sqlx::query_as(&format!(
        "{SELECT_LIST} WHERE l.status = 'PUBLISHED' AND l.id <> $1
           AND (l.category_id IS NOT DISTINCT FROM $2 OR l.tags && $3)
         ORDER BY (l.category_id IS NOT DISTINCT FROM $2) DESC, l.published_at DESC LIMIT 4"
    ))
    .bind(item.id)
    .bind(item.category_id)
    .bind(&item.tags)
    .fetch_all(&st.db)
    .await?;
    Ok(Json(Detail { item, related }))
}

async fn load(st: &AppState, id: Uuid) -> AppResult<LibraryRow> {
    Ok(sqlx::query_as(&format!("SELECT {COLS}, l.body {FROM} WHERE l.id = $1")).bind(id).fetch_one(&st.db).await?)
}

async fn get_admin(State(st): State<AppState>, user: AuthUser, Path(id): Path<Uuid>) -> AppResult<Json<LibraryRow>> {
    user.require(Role::Admin)?;
    Ok(Json(load(&st, id).await?))
}

async fn categories(State(st): State<AppState>) -> AppResult<Json<Vec<CategoryRow>>> {
    let rows: Vec<CategoryRow> = sqlx::query_as(
        "SELECT c.id, c.name, c.slug, c.description, c.sort_order,
                COUNT(l.id) FILTER (WHERE l.status = 'PUBLISHED') AS item_count
           FROM categories c LEFT JOIN library_items l ON l.category_id = c.id
          GROUP BY c.id ORDER BY c.sort_order, c.name",
    )
    .fetch_all(&st.db)
    .await?;
    Ok(Json(rows))
}

async fn tags(State(st): State<AppState>) -> AppResult<Json<Vec<(String, i64)>>> {
    let rows: Vec<(String, i64)> = sqlx::query_as(
        "SELECT t, COUNT(*) FROM library_items, unnest(tags) t WHERE status = 'PUBLISHED'
          GROUP BY t ORDER BY COUNT(*) DESC, t LIMIT 40",
    )
    .fetch_all(&st.db)
    .await?;
    Ok(Json(rows))
}

#[derive(Debug, Deserialize)]
pub struct ItemInput {
    pub title: String,
    pub kind: String,
    pub category_id: Option<Uuid>,
    pub summary: Option<String>,
    pub body: Option<String>,
    pub legal_reference: Option<String>,
    pub file_url: Option<String>,
    pub file_name: Option<String>,
    pub video_url: Option<String>,
    #[serde(default)]
    pub tags: Vec<String>,
    pub status: String,
}

fn validate(mut i: ItemInput) -> AppResult<ItemInput> {
    i.title = required(&i.title, "título")?;
    i.kind = i.kind.trim().to_uppercase();
    if !KINDS.contains(&i.kind.as_str()) {
        return Err(AppError::bad("Tipo de conteúdo inválido"));
    }
    i.status = i.status.trim().to_uppercase();
    if i.status != "DRAFT" && i.status != "PUBLISHED" {
        return Err(AppError::bad("Status inválido"));
    }
    i.summary = clean(i.summary);
    i.legal_reference = clean(i.legal_reference);
    i.file_url = clean(i.file_url);
    i.file_name = clean(i.file_name);
    i.video_url = clean(i.video_url);
    let mut tags: Vec<String> = i
        .tags
        .iter()
        .map(|t| t.trim().to_lowercase())
        .filter(|t| !t.is_empty() && t.len() <= 40)
        .collect();
    tags.sort();
    tags.dedup();
    tags.truncate(15);
    i.tags = tags;
    Ok(i)
}

async fn create(
    State(st): State<AppState>,
    user: AuthUser,
    Json(input): Json<ItemInput>,
) -> AppResult<(StatusCode, Json<LibraryRow>)> {
    user.require(Role::Admin)?;
    let v = validate(input)?;
    let slug = unique_slug(&st.db, "library_items", &v.title, None).await?;
    let id: Uuid = sqlx::query_scalar(
        "INSERT INTO library_items (slug, title, kind, category_id, summary, body, legal_reference, file_url, file_name, video_url, tags, status, author_id, published_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13, CASE WHEN $12 = 'PUBLISHED' THEN now() END) RETURNING id",
    )
    .bind(slug)
    .bind(v.title)
    .bind(v.kind)
    .bind(v.category_id)
    .bind(v.summary)
    .bind(v.body.unwrap_or_default())
    .bind(v.legal_reference)
    .bind(v.file_url)
    .bind(v.file_name)
    .bind(v.video_url)
    .bind(v.tags)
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
    Json(input): Json<ItemInput>,
) -> AppResult<Json<LibraryRow>> {
    user.require(Role::Admin)?;
    let current = load(&st, id).await?;
    let v = validate(input)?;
    let slug = if current.title != v.title {
        unique_slug(&st.db, "library_items", &v.title, Some(id)).await?
    } else {
        current.slug
    };
    sqlx::query(
        "UPDATE library_items SET slug=$2, title=$3, kind=$4, category_id=$5, summary=$6, body=$7, legal_reference=$8,
                file_url=$9, file_name=$10, video_url=$11, tags=$12, status=$13,
                published_at = CASE WHEN $13 = 'PUBLISHED' THEN COALESCE(published_at, now()) ELSE published_at END,
                updated_at = now()
          WHERE id = $1",
    )
    .bind(id)
    .bind(slug)
    .bind(v.title)
    .bind(v.kind)
    .bind(v.category_id)
    .bind(v.summary)
    .bind(v.body.unwrap_or_default())
    .bind(v.legal_reference)
    .bind(v.file_url)
    .bind(v.file_name)
    .bind(v.video_url)
    .bind(v.tags)
    .bind(v.status)
    .execute(&st.db)
    .await?;
    Ok(Json(load(&st, id).await?))
}

async fn remove(State(st): State<AppState>, user: AuthUser, Path(id): Path<Uuid>) -> AppResult<StatusCode> {
    user.require(Role::Admin)?;
    let r = sqlx::query("DELETE FROM library_items WHERE id = $1").bind(id).execute(&st.db).await?;
    if r.rows_affected() == 0 {
        return Err(AppError::NotFound);
    }
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Debug, Deserialize)]
pub struct CategoryInput {
    pub name: String,
    pub description: Option<String>,
    pub sort_order: Option<i32>,
}

async fn create_category(
    State(st): State<AppState>,
    user: AuthUser,
    Json(i): Json<CategoryInput>,
) -> AppResult<StatusCode> {
    user.require(Role::Admin)?;
    let name = required(&i.name, "nome")?;
    let slug = unique_slug(&st.db, "categories", &name, None).await?;
    sqlx::query("INSERT INTO categories (name, slug, description, sort_order) VALUES ($1,$2,$3,$4)")
        .bind(name)
        .bind(slug)
        .bind(clean(i.description))
        .bind(i.sort_order.unwrap_or(99))
        .execute(&st.db)
        .await?;
    Ok(StatusCode::CREATED)
}

async fn update_category(
    State(st): State<AppState>,
    user: AuthUser,
    Path(id): Path<Uuid>,
    Json(i): Json<CategoryInput>,
) -> AppResult<StatusCode> {
    user.require(Role::Admin)?;
    let name = required(&i.name, "nome")?;
    let r = sqlx::query("UPDATE categories SET name=$2, description=$3, sort_order=COALESCE($4, sort_order) WHERE id=$1")
        .bind(id)
        .bind(name)
        .bind(clean(i.description))
        .bind(i.sort_order)
        .execute(&st.db)
        .await?;
    if r.rows_affected() == 0 {
        return Err(AppError::NotFound);
    }
    Ok(StatusCode::NO_CONTENT)
}

async fn delete_category(State(st): State<AppState>, user: AuthUser, Path(id): Path<Uuid>) -> AppResult<StatusCode> {
    user.require(Role::Admin)?;
    sqlx::query("DELETE FROM categories WHERE id = $1").bind(id).execute(&st.db).await?;
    Ok(StatusCode::NO_CONTENT)
}
