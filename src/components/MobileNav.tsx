import { useEffect } from "react";
import { Menu, X, ArrowUpRight } from "lucide-react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { NAV_ITEMS } from "../data/navigation";
import { useAuth } from "../lib/auth";
import { Avatar } from "./Avatar";
import { Logo } from "./Logo";
import { Zaza } from "./Zaza";

type MobileNavProps = {
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
};

export function MobileHeader({ open, onOpen }: Pick<MobileNavProps, "open" | "onOpen">) {
  return (
    <header className="mobile-header">
      <Logo tone="dark" />
      <div className="mobile-header__right">
        <Zaza pose="happy" size={34} className="mobile-header__zaza" />
        <button
          type="button"
          className="mobile-header__btn"
          onClick={onOpen}
          aria-label="Open navigation menu"
          aria-expanded={open}
          aria-controls="mobile-drawer"
        >
          <Menu size={20} strokeWidth={1.7} aria-hidden="true" />
        </button>
      </div>
    </header>
  );
}

export function MobileDrawer({ open, onClose }: Pick<MobileNavProps, "open" | "onClose">) {
  const location = useLocation();
  const { profile, user } = useAuth();
  const name = (profile?.nickname ?? "").trim();
  const email = profile?.email || user?.email || "";

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);

  return (
    <div
      id="mobile-drawer"
      className={`mobile-drawer ${open ? "is-open" : ""}`.trim()}
      aria-hidden={!open}
    >
      <div className="mobile-drawer__top">
        <Logo tone="light" onClick={onClose} />
        <button type="button" className="mobile-drawer__close" onClick={onClose} aria-label="Close navigation menu">
          <X size={20} strokeWidth={1.7} aria-hidden="true" />
        </button>
      </div>

      <p className="mobile-drawer__tagline">
        Your space, <em>at your pace.</em>
      </p>

      <nav className="mobile-nav" aria-label="Mobile navigation">
        {NAV_ITEMS.map((item, i) => {
          const active = item.to === "/" ? location.pathname === "/" : location.pathname.startsWith(item.to);
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={onClose}
              tabIndex={open ? 0 : -1}
              className={`mobile-nav__link ${active ? "is-active" : ""}`.trim()}
            >
              <span className="mobile-nav__index">{String(i + 1).padStart(2, "0")}</span>
              <span className="mobile-nav__label">{item.label}</span>
              <item.icon size={19} strokeWidth={1.5} aria-hidden="true" className="mobile-nav__icon" />
            </NavLink>
          );
        })}
      </nav>

      <Link to="/profile" className="mobile-drawer__profile" onClick={onClose} tabIndex={open ? 0 : -1}>
        <Avatar name={name} size={40} tone="ivory" />
        <span className="mobile-drawer__profile-text">
          <span className="mobile-drawer__profile-name">{name || "Your profile"}</span>
          <span className="mobile-drawer__profile-meta">{email || "Personal space"}</span>
        </span>
        <ArrowUpRight size={18} aria-hidden="true" />
      </Link>
    </div>
  );
}
