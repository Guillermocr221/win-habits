//! Une los datos con la app: comandos de la interfaz, cambio de día y guardado
//! del temporizador.

use std::sync::Mutex;

use chrono::{Local, NaiveDate, Utc};
use tauri::{AppHandle, Emitter, Manager, State, async_runtime};
use tauri_plugin_sql::{DbInstances, DbPool};

use crate::{
    alerts, days,
    habits::{Habit, HabitsChange},
    stats::Stats,
    store::{Change, DB_URL, Entry, FLUSH_MS, Store, Today},
    system::{self, Timer},
    tray,
};

pub type AppStore = Store<Local>;

/// Último día mostrado, para detectar el cambio.
struct ShownDay(Mutex<NaiveDate>);

pub fn now() -> i64 {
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
                sync(&app, &today);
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

/// Silencia o reactiva los recordatorios de hoy desde la bandeja.
pub fn set_muted(app: &AppHandle, muted: bool) {
    let app = app.clone();
    async_runtime::spawn(async move {
        let change = Change::Habits(HabitsChange::SetMuted { muted });
        match app.state::<AppStore>().apply(now(), change).await {
            Ok(today) => {
                sync(&app, &today);
                let _ = app.emit("today", today);
            }
            Err(error) => eprintln!("no se pudieron silenciar los avisos: {error}"),
        }
    });
}

/// Ajusta la bandeja y el guardado periódico, que solo hace falta mientras
/// corre un temporizador.
fn sync(app: &AppHandle, today: &Today) {
    tray::sync_muted(app, today.muted);
    let running = today.timer.is_some();
    let _ = app.run_on_main_thread(move || {
        if running {
            system::schedule(Timer::Flush, FLUSH_MS);
        } else {
            system::cancel(Timer::Flush);
        }
    });
}

type Reply<T> = Result<T, String>;

#[tauri::command]
pub async fn get_today(app: AppHandle, store: State<'_, AppStore>) -> Reply<Today> {
    let today = store.today(now()).await.map_err(|e| e.to_string())?;
    sync(&app, &today);
    Ok(today)
}

#[tauri::command]
pub async fn apply_change(
    app: AppHandle,
    store: State<'_, AppStore>,
    change: Change,
) -> Reply<Today> {
    let habits_changed = matches!(change, Change::Habits(_));
    let today = store
        .apply(now(), change)
        .await
        .map_err(|e| e.to_string())?;
    sync(&app, &today);
    if habits_changed {
        alerts::reschedule(&app);
    }
    Ok(today)
}

#[tauri::command]
pub async fn list_habits(store: State<'_, AppStore>) -> Reply<Vec<Habit>> {
    store.list_habits().await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn get_history(store: State<'_, AppStore>, from: NaiveDate) -> Reply<Vec<Entry>> {
    store.history(from).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn get_stats(store: State<'_, AppStore>, habit: i64) -> Reply<Stats> {
    store.stats(habit, now()).await.map_err(|e| e.to_string())
}
