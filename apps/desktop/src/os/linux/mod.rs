pub mod dbus;
pub mod kwin;
pub mod launch;
pub mod x11;

/// Child web views, global shortcuts and window positions need X11 (XWayland under Wayland).
/// `GDK_BACKEND=wayland` can still pick Wayland. Started apps keep the session default.
pub fn prepare() {
    gtk::gdk::set_allowed_backends("x11,*");
}
