use axum::{
    extract::{Multipart, State},
    http::StatusCode,
    routing::post,
    Json, Router,
};
use serde_json::{json, Value};
use tokio::io::AsyncWriteExt;
use uuid::Uuid;

use crate::{
    auth::AuthUser,
    error::{AppError, AppResult},
    AppState,
};

pub fn admin() -> Router<AppState> {
    Router::new().route("/uploads", post(upload))
}

/// Extensões aceitas. SVG/HTML ficam de fora para evitar XSS via arquivos servidos.
const ALLOWED: &[(&str, &str)] = &[
    ("jpg", "image/jpeg"),
    ("jpeg", "image/jpeg"),
    ("png", "image/png"),
    ("webp", "image/webp"),
    ("gif", "image/gif"),
    ("pdf", "application/pdf"),
    ("doc", "application/msword"),
    ("docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"),
    ("odt", "application/vnd.oasis.opendocument.text"),
    ("ppt", "application/vnd.ms-powerpoint"),
    ("pptx", "application/vnd.openxmlformats-officedocument.presentationml.presentation"),
    ("xls", "application/vnd.ms-excel"),
    ("xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"),
    ("txt", "text/plain"),
    ("mp3", "audio/mpeg"),
    ("mp4", "video/mp4"),
];

async fn upload(
    State(st): State<AppState>,
    user: AuthUser,
    mut mp: Multipart,
) -> AppResult<(StatusCode, Json<Value>)> {
    while let Some(mut field) = mp.next_field().await.map_err(|e| AppError::bad(e.to_string()))? {
        if field.name() != Some("file") {
            continue;
        }
        let original = field.file_name().unwrap_or("arquivo").to_string();
        let ext = original.rsplit_once('.').map(|(_, e)| e.to_lowercase()).unwrap_or_default();
        let Some((_, mime)) = ALLOWED.iter().find(|(e, _)| *e == ext) else {
            return Err(AppError::bad("Tipo de arquivo não permitido"));
        };
        let stored = format!("{}.{}", Uuid::new_v4(), ext);
        let path = std::path::Path::new(&st.cfg.upload_dir).join(&stored);
        let mut file = tokio::fs::File::create(&path).await.map_err(anyhow::Error::from)?;
        let mut size: i64 = 0;
        loop {
            match field.chunk().await {
                Ok(Some(chunk)) => {
                    size += chunk.len() as i64;
                    file.write_all(&chunk).await.map_err(anyhow::Error::from)?;
                }
                Ok(None) => break,
                Err(e) => {
                    drop(file);
                    let _ = tokio::fs::remove_file(&path).await;
                    return Err(AppError::bad(format!("Falha no upload: {e}")));
                }
            }
        }
        file.flush().await.map_err(anyhow::Error::from)?;
        sqlx::query(
            "INSERT INTO uploads (original_name, stored_name, mime, size_bytes, uploaded_by) VALUES ($1,$2,$3,$4,$5)",
        )
        .bind(&original)
        .bind(&stored)
        .bind(mime)
        .bind(size)
        .bind(user.id)
        .execute(&st.db)
        .await?;
        return Ok((
            StatusCode::CREATED,
            Json(json!({ "url": format!("/uploads/{stored}"), "name": original, "size": size, "mime": mime })),
        ));
    }
    Err(AppError::bad("Nenhum arquivo enviado (campo 'file')"))
}
