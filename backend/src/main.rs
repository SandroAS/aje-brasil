mod auth;
mod config;
mod error;
mod mail;
mod routes;
mod seed;
mod util;

use std::{net::SocketAddr, sync::Arc, time::Duration};

use axum::{extract::DefaultBodyLimit, Router};
use sqlx::postgres::PgPoolOptions;
use tower_http::{compression::CompressionLayer, services::ServeDir, trace::TraceLayer};
use tracing_subscriber::EnvFilter;

#[derive(Clone)]
pub struct AppState {
    pub db: sqlx::PgPool,
    pub cfg: Arc<config::Config>,
    pub mailer: Arc<mail::Mailer>,
}

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    let _ = dotenvy::dotenv();
    tracing_subscriber::fmt()
        .with_env_filter(
            EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| EnvFilter::new("aje_api=info,tower_http=info")),
        )
        .init();

    let cfg = config::Config::from_env()?;

    let db = PgPoolOptions::new()
        .max_connections(10)
        .acquire_timeout(Duration::from_secs(10))
        .connect(&cfg.database_url)
        .await?;

    sqlx::migrate!("./migrations").run(&db).await?;
    seed::run(&db, &cfg).await?;
    tokio::fs::create_dir_all(&cfg.upload_dir).await?;

    // limpeza periódica de sessões expiradas
    {
        let db = db.clone();
        tokio::spawn(async move {
            loop {
                let _ = sqlx::query("DELETE FROM sessions WHERE expires_at < now()")
                    .execute(&db)
                    .await;
                tokio::time::sleep(Duration::from_secs(3600)).await;
            }
        });
    }

    let mailer = mail::Mailer::from_config(&cfg)?;
    let state = AppState {
        db,
        cfg: Arc::new(cfg.clone()),
        mailer: Arc::new(mailer),
    };

    let app = Router::new()
        .nest("/api", routes::router())
        .nest_service("/uploads", ServeDir::new(&cfg.upload_dir))
        .layer(DefaultBodyLimit::max(cfg.max_upload_mb * 1024 * 1024))
        .layer(CompressionLayer::new())
        .layer(TraceLayer::new_for_http())
        .with_state(state);

    let addr: SocketAddr = cfg.bind_addr.parse()?;
    tracing::info!("AJE-Brasil API ouvindo em http://{addr}");
    let listener = tokio::net::TcpListener::bind(addr).await?;
    axum::serve(listener, app)
        .with_graceful_shutdown(shutdown_signal())
        .await?;
    Ok(())
}

async fn shutdown_signal() {
    let ctrl_c = async {
        let _ = tokio::signal::ctrl_c().await;
    };
    #[cfg(unix)]
    let terminate = async {
        if let Ok(mut s) =
            tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate())
        {
            s.recv().await;
        }
    };
    #[cfg(not(unix))]
    let terminate = std::future::pending::<()>();
    tokio::select! { _ = ctrl_c => {}, _ = terminate => {} }
}
