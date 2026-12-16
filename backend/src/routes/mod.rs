use axum::{routing::get, Router};

use crate::AppState;

mod account;
mod library;
mod people;
mod posts;
mod site;
mod states;
mod uploads;
mod users;

pub fn router() -> Router<AppState> {
    let public = Router::new()
        .route("/health", get(|| async { "ok" }))
        .merge(site::public())
        .merge(account::public())
        .merge(posts::public())
        .merge(library::public())
        .merge(states::public())
        .merge(people::public())
        .merge(users::public());

    let admin = Router::new()
        .merge(site::admin())
        .merge(account::admin())
        .merge(posts::admin())
        .merge(library::admin())
        .merge(states::admin())
        .merge(people::admin())
        .merge(users::admin())
        .merge(uploads::admin());

    public.nest("/admin", admin)
}
