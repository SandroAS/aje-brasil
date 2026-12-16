use std::collections::HashMap;

use axum::{
    extract::{Path, State},
    routing::{get, put},
    Json, Router,
};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sqlx::FromRow;

use super::{people::MandateRow, posts::PostRow};
use crate::{
    auth::{AuthUser, Role},
    error::AppResult,
    util::clean,
    AppState,
};

#[derive(Debug, Serialize, FromRow)]
pub struct StateRow {
    pub uf: String,
    pub name: String,
    pub region: String,
    pub email: Option<String>,
    pub phone: Option<String>,
    pub whatsapp: Option<String>,
    pub instagram: Option<String>,
    pub website: Option<String>,
    pub city: Option<String>,
    pub address: Option<String>,
    pub about: Option<String>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Serialize)]
pub struct StateWithReps {
    #[serde(flatten)]
    pub state: StateRow,
    pub representatives: Vec<RepBrief>,
}

#[derive(Debug, Serialize, Clone, FromRow)]
pub struct RepBrief {
    #[serde(skip)]
    pub state_uf: String,
    pub person_slug: String,
    pub person_name: String,
    pub person_photo: Option<String>,
    pub title: String,
}

const STATE_COLS: &str =
    "uf, name, region, email, phone, whatsapp, instagram, website, city, address, about, updated_at";

pub fn public() -> Router<AppState> {
    Router::new()
        .route("/states", get(list))
        .route("/states/{uf}", get(detail))
}

pub fn admin() -> Router<AppState> {
    Router::new().route("/states/{uf}", put(update))
}

async fn list(State(st): State<AppState>) -> AppResult<Json<Vec<StateWithReps>>> {
    let states: Vec<StateRow> =
        sqlx::query_as(&format!("SELECT {STATE_COLS} FROM states ORDER BY (uf = 'BR') DESC, name"))
            .fetch_all(&st.db)
            .await?;
    let reps: Vec<RepBrief> = sqlx::query_as(
        "SELECT m.state_uf, p.slug AS person_slug, p.full_name AS person_name, p.photo_url AS person_photo, m.title
           FROM mandates m JOIN people p ON p.id = m.person_id
          WHERE m.start_date <= current_date AND (m.end_date IS NULL OR m.end_date >= current_date)
          ORDER BY m.start_date",
    )
    .fetch_all(&st.db)
    .await?;
    let mut by_uf: HashMap<String, Vec<RepBrief>> = HashMap::new();
    for r in reps {
        by_uf.entry(r.state_uf.clone()).or_default().push(r);
    }
    Ok(Json(
        states
            .into_iter()
            .map(|s| StateWithReps { representatives: by_uf.remove(&s.uf).unwrap_or_default(), state: s })
            .collect(),
    ))
}

async fn detail(State(st): State<AppState>, Path(uf): Path<String>) -> AppResult<Json<Value>> {
    let uf = uf.to_uppercase();
    let state: StateRow = sqlx::query_as(&format!("SELECT {STATE_COLS} FROM states WHERE uf = $1"))
        .bind(&uf)
        .fetch_one(&st.db)
        .await?;
    let mandates: Vec<MandateRow> = sqlx::query_as(&format!(
        "{} WHERE m.state_uf = $1 ORDER BY m.start_date DESC",
        super::people::MANDATE_SELECT
    ))
    .bind(&uf)
    .fetch_all(&st.db)
    .await?;
    let today = Utc::now().date_naive();
    let (mut current, mut past, mut upcoming) = (vec![], vec![], vec![]);
    for m in mandates {
        if m.start_date > today {
            upcoming.push(m);
        } else if m.end_date.map(|e| e < today).unwrap_or(false) {
            past.push(m);
        } else {
            current.push(m);
        }
    }
    let posts: Vec<PostRow> = sqlx::query_as(&format!(
        "{} WHERE p.status = 'PUBLISHED' AND p.state_uf = $1 ORDER BY p.published_at DESC LIMIT 6",
        super::posts::SELECT_LIST
    ))
    .bind(&uf)
    .fetch_all(&st.db)
    .await?;
    Ok(Json(json!({
        "state": state,
        "current": current,
        "past": past,
        "upcoming": upcoming,
        "posts": posts,
    })))
}

#[derive(Debug, Deserialize)]
pub struct StateInput {
    pub email: Option<String>,
    pub phone: Option<String>,
    pub whatsapp: Option<String>,
    pub instagram: Option<String>,
    pub website: Option<String>,
    pub city: Option<String>,
    pub address: Option<String>,
    pub about: Option<String>,
}

async fn update(
    State(st): State<AppState>,
    user: AuthUser,
    Path(uf): Path<String>,
    Json(i): Json<StateInput>,
) -> AppResult<Json<StateRow>> {
    let uf = uf.to_uppercase();
    if !user.is(Role::Admin) {
        // representantes podem editar o contato do próprio estado enquanto o mandato estiver vigente
        let allowed: bool = sqlx::query_scalar(
            "SELECT EXISTS(SELECT 1 FROM mandates WHERE person_id = $1 AND state_uf = $2
               AND start_date <= current_date AND (end_date IS NULL OR end_date >= current_date))",
        )
        .bind(user.person_id)
        .bind(&uf)
        .fetch_one(&st.db)
        .await?;
        if !allowed {
            return Err(crate::error::AppError::Forbidden);
        }
    }
    let row: StateRow = sqlx::query_as(&format!(
        "UPDATE states SET email=$2, phone=$3, whatsapp=$4, instagram=$5, website=$6, city=$7, address=$8, about=$9, updated_at=now()
          WHERE uf=$1 RETURNING {STATE_COLS}"
    ))
    .bind(&uf)
    .bind(clean(i.email))
    .bind(clean(i.phone))
    .bind(clean(i.whatsapp))
    .bind(clean(i.instagram))
    .bind(clean(i.website))
    .bind(clean(i.city))
    .bind(clean(i.address))
    .bind(clean(i.about))
    .fetch_one(&st.db)
    .await?;
    Ok(Json(row))
}
