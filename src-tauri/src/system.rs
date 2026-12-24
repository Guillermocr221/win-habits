//! Ventana oculta que recibe los avisos de Windows (suspensión, cambio de hora,
//! monitores, reinicio de explorer.exe) y los temporizadores de la app.

use std::sync::{
    OnceLock,
    atomic::{AtomicIsize, Ordering},
};

use tauri::AppHandle;
use windows::{
    Win32::{
        Foundation::{HANDLE, HWND, LPARAM, LRESULT, WPARAM},
        System::{LibraryLoader::GetModuleHandleW, Power::RegisterSuspendResumeNotification},
        UI::WindowsAndMessaging::*,
    },
    core::w,
};

use crate::{alerts, desktop, journal, widget};

#[derive(Clone, Copy)]
#[repr(usize)]
pub enum Timer {
    /// Recoloca el widget sobre el escritorio.
    Restack = 1,
    /// Comprueba que el widget siga en un monitor conectado.
    Rescue,
    /// Guarda la posición cuando se deja de mover el widget.
    SavePosition,
    /// Guarda el tiempo del temporizador en marcha.
    Flush,
    /// Cambio de día.
    Midnight,
    /// Próximo recordatorio.
    Reminder,
}

static APP: OnceLock<AppHandle> = OnceLock::new();
static TASKBAR_CREATED: OnceLock<u32> = OnceLock::new();
static LISTENER: AtomicIsize = AtomicIsize::new(0);

fn listener() -> HWND {
    HWND(LISTENER.load(Ordering::Relaxed) as *mut _)
}

pub fn app() -> Option<&'static AppHandle> {
    APP.get()
}

/// (Re)inicia un temporizador; varias llamadas seguidas equivalen a una. Solo
/// funciona desde el hilo principal, dueño de la ventana.
pub fn schedule(timer: Timer, ms: u32) {
    if !listener().is_invalid() {
        unsafe { SetTimer(Some(listener()), timer as usize, ms, None) };
    }
}

pub fn cancel(timer: Timer) {
    let _ = unsafe { KillTimer(Some(listener()), timer as usize) };
}

/// Crea la ventana. Debe llamarse desde el hilo principal.
pub fn listen(app: &AppHandle) -> windows::core::Result<()> {
    let _ = APP.set(app.clone());
    unsafe {
        let _ = TASKBAR_CREATED.set(RegisterWindowMessageW(w!("TaskbarCreated")));
        let instance = GetModuleHandleW(None)?.into();
        let class = WNDCLASSW {
            lpfnWndProc: Some(listener_proc),
            hInstance: instance,
            lpszClassName: w!("HabitWidgetListener"),
            ..Default::default()
        };
        RegisterClassW(&class);
        // No puede ser HWND_MESSAGE: esas ventanas no reciben los avisos generales.
        let hwnd = CreateWindowExW(
            WS_EX_TOOLWINDOW,
            class.lpszClassName,
            w!(""),
            WS_POPUP,
            0,
            0,
            0,
            0,
            None,
            None,
            Some(instance),
            None,
        )?;
        LISTENER.store(hwnd.0 as isize, Ordering::Relaxed);
        // Necesario en equipos con suspensión moderna.
        let _ = RegisterSuspendResumeNotification(HANDLE(hwnd.0), DEVICE_NOTIFY_WINDOW_HANDLE);
    }
    desktop::watch_foreground();
    Ok(())
}

fn on_timer(app: &AppHandle, id: usize) {
    const RESTACK: usize = Timer::Restack as usize;
    const RESCUE: usize = Timer::Rescue as usize;
    const SAVE: usize = Timer::SavePosition as usize;
    const FLUSH: usize = Timer::Flush as usize;
    const MIDNIGHT: usize = Timer::Midnight as usize;
    const REMINDER: usize = Timer::Reminder as usize;
    match id {
        RESTACK => {
            if desktop::retry_restack() {
                cancel(Timer::Restack);
            }
        }
        RESCUE => {
            cancel(Timer::Rescue);
            widget::rescue(app);
        }
        SAVE => {
            cancel(Timer::SavePosition);
            widget::save_position(app);
        }
        FLUSH => journal::refresh(app),
        MIDNIGHT => journal::clock_changed(app),
        REMINDER => alerts::check(app),
        _ => {}
    }
}

unsafe extern "system" fn listener_proc(
    hwnd: HWND,
    msg: u32,
    wparam: WPARAM,
    lparam: LPARAM,
) -> LRESULT {
    if let Some(app) = APP.get() {
        match msg {
            WM_TIMER => on_timer(app, wparam.0),
            // Espera a que Windows termine de reorganizar los monitores.
            WM_DISPLAYCHANGE => schedule(Timer::Rescue, 1000),
            WM_TIMECHANGE => {
                journal::clock_changed(app);
                alerts::skip_missed(app);
            }
            WM_POWERBROADCAST => match wparam.0 as u32 {
                PBT_APMSUSPEND => journal::pause_now(app),
                PBT_APMRESUMEAUTOMATIC => {
                    alerts::skip_missed(app);
                    journal::clock_changed(app);
                    journal::refresh(app);
                }
                _ => {}
            },
            WM_ENDSESSION if wparam.0 != 0 => journal::pause_now(app),
            _ if TASKBAR_CREATED.get() == Some(&msg) => desktop::schedule_restack(),
            _ => {}
        }
    }
    unsafe { DefWindowProcW(hwnd, msg, wparam, lparam) }
}
