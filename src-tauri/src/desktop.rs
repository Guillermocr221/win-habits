//! Integración con el escritorio de Windows.
//!
//! El widget se mantiene justo encima de la ventana del escritorio y debajo de
//! todas las demás. Win + D sube el escritorio por encima de las ventanas, así
//! que el widget se recoloca cada vez que cambia la ventana activa.
//!
//! No se usa el escritorio como ventana propietaria: Windows le daría el foco al
//! widget durante Win + D (y ya no restauraría las demás ventanas) y lo
//! destruiría al cerrarse explorer.exe. `alwaysOnBottom` tampoco sirve, porque
//! deja el widget debajo del escritorio.

use std::sync::atomic::{AtomicBool, AtomicIsize, AtomicU32, Ordering};

use windows::{
    Win32::{
        Foundation::{HWND, LPARAM, LRESULT, WPARAM},
        UI::{
            Accessibility::{HWINEVENTHOOK, SetWinEventHook},
            Shell::{DefSubclassProc, SetWindowSubclass},
            WindowsAndMessaging::*,
        },
    },
    core::{BOOL, w},
};

use crate::{
    journal,
    placement::Rect,
    system::{self, Timer},
};

/// Intentos de encontrar el escritorio mientras explorer.exe arranca (20 s).
const RESTACK_TRIES: u32 = 100;

static WIDGET: AtomicIsize = AtomicIsize::new(0);
static HOST: AtomicIsize = AtomicIsize::new(0);
static TRIES: AtomicU32 = AtomicU32::new(0);
/// El usuario ha hecho clic en el widget, que por eso puede tener el foco.
static CLICKED: AtomicBool = AtomicBool::new(false);

fn load(handle: &AtomicIsize) -> HWND {
    HWND(handle.load(Ordering::Relaxed) as *mut _)
}

fn has_icons(hwnd: HWND) -> bool {
    unsafe { FindWindowExW(Some(hwnd), None, w!("SHELLDLL_DefView"), None).is_ok() }
}

/// Ventana de primer nivel que contiene los íconos del escritorio. Suele ser
/// `Progman`, pero puede ser una `WorkerW` y cambia al reiniciar explorer.exe.
fn find_host() -> Option<HWND> {
    unsafe extern "system" fn visit(hwnd: HWND, out: LPARAM) -> BOOL {
        if has_icons(hwnd) {
            unsafe { *(out.0 as *mut HWND) = hwnd };
            return false.into();
        }
        true.into()
    }
    let cached = load(&HOST);
    if !cached.is_invalid() && has_icons(cached) {
        return Some(cached);
    }
    let mut host = HWND::default();
    // Devuelve error cuando `visit` corta la búsqueda; el resultado está en `host`.
    let _ = unsafe { EnumWindows(Some(visit), LPARAM(&raw mut host as isize)) };
    HOST.store(host.0 as isize, Ordering::Relaxed);
    (!host.is_invalid()).then_some(host)
}

/// Ventana tras la que debe ir el widget para quedar justo encima del
/// escritorio, o `None` si ya está en su sitio o no hay escritorio.
fn insert_after(widget: HWND) -> Option<HWND> {
    let host = find_host()?;
    unsafe {
        match GetWindow(host, GW_HWNDPREV) {
            Ok(above) if above == widget => None,
            // Colocarse tras una ventana "siempre visible" contagia ese estado.
            Ok(above) if GetWindowLongPtrW(above, GWL_EXSTYLE) & WS_EX_TOPMOST.0 as isize == 0 => {
                Some(above)
            }
            _ => Some(HWND_TOP),
        }
    }
}

fn restack() {
    let widget = load(&WIDGET);
    if !widget.is_invalid() && insert_after(widget).is_some() {
        // El orden definitivo lo decide `widget_proc`.
        let flags = SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_NOOWNERZORDER;
        let _ = unsafe { SetWindowPos(widget, Some(HWND_TOP), 0, 0, 0, 0, flags) };
    }
}

/// Estilo que saca al widget de la barra de tareas y de Alt + Tab, y evita que
/// Windows le dé el foco por su cuenta.
fn fix_style(style: u32) -> u32 {
    let style = (style | WS_EX_TOOLWINDOW.0) & !WS_EX_APPWINDOW.0;
    if CLICKED.load(Ordering::Relaxed) {
        style & !WS_EX_NOACTIVATE.0
    } else {
        style | WS_EX_NOACTIVATE.0
    }
}

fn apply_style(hwnd: HWND) {
    unsafe {
        let style = GetWindowLongPtrW(hwnd, GWL_EXSTYLE) as u32;
        SetWindowLongPtrW(hwnd, GWL_EXSTYLE, fix_style(style) as isize);
    }
}

/// Permite que el widget reciba el foco hasta que lo pierda. Con
/// `WS_EX_NOACTIVATE`, Windows no lo activa ni al hacer clic.
pub fn allow_focus(hwnd: HWND) {
    CLICKED.store(true, Ordering::Relaxed);
    apply_style(hwnd);
}

/// Mueve la ventana y cambia su tamaño a la vez, para que no se vea en dos pasos.
pub fn set_bounds(hwnd: HWND, to: Rect) {
    let flags = SWP_NOZORDER | SWP_NOACTIVATE | SWP_NOOWNERZORDER;
    let _ = unsafe { SetWindowPos(hwnd, None, to.x, to.y, to.w, to.h, flags) };
}

/// Pega la ventana al escritorio. Debe llamarse desde el hilo principal.
pub fn adopt(hwnd: HWND) {
    WIDGET.store(hwnd.0 as isize, Ordering::Relaxed);
    let _ = unsafe { SetWindowSubclass(hwnd, Some(widget_proc), 1, 0) };
    apply_style(hwnd);
    restack();
    // Al iniciar sesión, el escritorio puede no existir todavía.
    schedule_restack();
}

unsafe extern "system" fn widget_proc(
    hwnd: HWND,
    msg: u32,
    wparam: WPARAM,
    lparam: LPARAM,
    _id: usize,
    _data: usize,
) -> LRESULT {
    let result = unsafe { DefSubclassProc(hwnd, msg, wparam, lparam) };
    match msg {
        WM_WINDOWPOSCHANGING => {
            let pos = unsafe { &mut *(lparam.0 as *mut WINDOWPOS) };
            if !pos.flags.contains(SWP_NOZORDER) {
                match insert_after(hwnd) {
                    Some(after) => pos.hwndInsertAfter = after,
                    None => pos.flags |= SWP_NOZORDER,
                }
            }
        }
        // Tauri reescribe los estilos al mostrar u ocultar la ventana.
        WM_STYLECHANGING if wparam.0 as i32 == GWL_EXSTYLE.0 => {
            let styles = unsafe { &mut *(lparam.0 as *mut STYLESTRUCT) };
            styles.styleNew = fix_style(styles.styleNew);
        }
        WM_ACTIVATE if wparam.0 as u32 & 0xFFFF == WA_INACTIVE => {
            CLICKED.store(false, Ordering::Relaxed);
            apply_style(hwnd);
        }
        _ => {}
    }
    result
}

unsafe extern "system" fn on_foreground(
    _hook: HWINEVENTHOOK,
    _event: u32,
    _hwnd: HWND,
    _object: i32,
    _child: i32,
    _thread: u32,
    _time: u32,
) {
    restack();
    // Repite cuando el escritorio haya terminado de moverse.
    schedule_restack();
    if let Some(app) = system::app() {
        journal::check_day(app);
    }
}

/// Recoloca el widget cada vez que cambia la ventana activa.
pub fn watch_foreground() {
    unsafe {
        SetWinEventHook(
            EVENT_SYSTEM_FOREGROUND,
            EVENT_SYSTEM_FOREGROUND,
            None,
            Some(on_foreground),
            0,
            0,
            WINEVENT_OUTOFCONTEXT,
        );
    }
}

pub fn schedule_restack() {
    TRIES.store(0, Ordering::Relaxed);
    system::schedule(Timer::Restack, 200);
}

/// Devuelve `false` si hay que volver a intentarlo.
pub fn retry_restack() -> bool {
    let tries = TRIES.fetch_add(1, Ordering::Relaxed);
    let done = find_host().is_some() || tries >= RESTACK_TRIES;
    if done {
        restack();
    }
    done
}
