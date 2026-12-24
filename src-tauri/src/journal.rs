//! Une los datos con la app: comandos de la interfaz, cambio de día y guardado
//! del temporizador.

use std::sync::Mutex;

use chrono::{Local, NaiveDate, Utc};
use tauri::{AppHandle, Emitter, Manager, State, async_runtime};
use tauri_plugin_sql::{DbInstances, DbPool};

use crate::{
    days,
    store::{Change, DB_URL, FLUSH_MS, Store, Today},
    system::{self, Timer},
};

type AppStore = Store<Local>;

/// Último día mostrado, para detectar el cambio.
struct ShownDay(Mutex<NaiveDate>);

fn now() -> i64 {
    Utc::now().timestamp_millis()
}

pub fn setup(app: &AppHandle) -> Result<(), Box<dyn std::error::Error>> {
    let store = async_runtime::block_on(async {
        let instances = app.state::<DbInstances>();
        let instances = instances.0.read().await;
        let Some(DbPool::Sqlite(pool)) = instances.get(DB_URL) else {
            return Err("la base de datos no se abrió".into());
        };
        let store = AppStore::new(pool.clone(), Local);
        store.recover().await?;
        Ok::<_, Box<dyn std::error::Error>>(store)
    })?;
    app.manage(ShownDay(Mutex::new(store.day(now()))));
    app.manage(store);
    schedule_midnight();
    Ok(())
}

fn schedule_midnight() {
    let now = now();
    let wait = days::next_day_start(now, &Local) - now;
    system::schedule(Timer::Midnight, wait.clamp(1_000, 86_400_000) as u32);
}

/// Avisa a la interfaz si ha cambiado el día. Es barato: se llama a medianoche,
/// al volver de suspensión, al cambiar la hora y al cambiar de ventana.
pub fn check_day(app: &AppHandle) {
    let (Some(store), Some(shown)) = (app.try_state::<AppStore>(), app.try_state::<ShownDay>())
    else {
        return;
    };
    let day = store.day(now());
    let changed = std::mem::replace(&mut *shown.0.lock().unwrap(), day) != day;
    if changed {
        refresh(app);
    }
}

/// Lo mismo, y vuelve a calcular cuánto falta para la próxima medianoche.
pub fn clock_changed(app: &AppHandle) {
    check_day(app);
    schedule_midnight();
}

/// Guarda el temporizador y envía el estado a la interfaz.
pub fn refresh(app: &AppHandle) {
    let app = app.clone();
    async_runtime::spawn(async move {
        match app.state::<AppStore>().today(now()).await {
            Ok(today) => {
                sync_flush(&app, &today);
                let _ = app.emit("today", today);
            }
            Err(error) => eprintln!("no se pudo leer el día: {error}"),
        }
    });
}

/// Pausa el temporizador antes de suspender, apagar o salir. Espera a que
/// quede guardado, porque el proceso puede terminar justo después.
pub fn pause_now(app: &AppHandle) {
    if let Some(store) = app.try_state::<AppStore>()
        && let Err(error) = async_runtime::block_on(store.apply(now(), Change::PauseTimer))
    {
        eprintln!("no se pudo guardar el temporizador: {error}");
    }
}

/// Mantiene el guardado periódico solo mientras corre un temporizador.
fn sync_flush(app: &AppHandle, today: &Today) {
    let running = today.timer.is_some();
    let _ = app.run_on_main_thread(move || {
        if running {
            system::schedule(Timer::Flush, FLUSH_MS);
        } else {
            system::cancel(Timer::Flush);
        }
    });
}

async fn apply(app: &AppHandle, store: &AppStore, change: Change) -> Result<Today, String> {
    let today = store
        .apply(now(), change)
        .await
        .map_err(|error| error.to_string())?;
    sync_flush(app, &today);
    Ok(today)
}

#[tauri::command]
pub async fn get_today(app: AppHandle, store: State<'_, AppStore>) -> Result<Today, String> {
    let today = store
        .today(now())
        .await
        .map_err(|error| error.to_string())?;
    sync_flush(&app, &today);
    Ok(today)
}

#[tauri::command]
pub async fn step_counter(
    app: AppHandle,
    store: State<'_, AppStore>,
    habit: i64,
    direction: i8,
) -> Result<Today, String> {
    apply(&app, &store, Change::Step { habit, direction }).await
}

#[tauri::command]
pub async fn toggle_check(
    app: AppHandle,
    store: State<'_, AppStore>,
    habit: i64,
) -> Result<Today, String> {
    apply(&app, &store, Change::Toggle { habit }).await
}

#[tauri::command]
pub async fn set_amount(
    app: AppHandle,
    store: State<'_, AppStore>,
    habit: i64,
    value: f64,
) -> Result<Today, String> {
    apply(&app, &store, Change::SetAmount { habit, value }).await
}

#[tauri::command]
pub async fn start_timer(
    app: AppHandle,
    store: State<'_, AppStore>,
    habit: i64,
) -> Result<Today, String> {
    apply(&app, &store, Change::StartTimer { habit }).await
}

#[tauri::command]
pub async fn pause_timer(app: AppHandle, store: State<'_, AppStore>) -> Result<Today, String> {
    apply(&app, &store, Change::PauseTimer).await
}

#[tauri::command]
pub async fn reset_timer(
    app: AppHandle,
    store: State<'_, AppStore>,
    habit: i64,
) -> Result<Today, String> {
    apply(&app, &store, Change::ResetTimer { habit }).await
}
