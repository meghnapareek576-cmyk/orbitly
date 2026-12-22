import { ChevronRight } from "lucide-react";
import { NavLink, Link } from "react-router-dom";
import { NAV_ITEMS } from "../data/navigation";
import { useAuth } from "../lib/auth";
import { Avatar } from "./Avatar";
import { Logo } from "./Logo";
import { PlanetDoodle, StarDoodle, SunflowerDoodle, UfoDoodle } from "./Doodles";
import { ZazaSide } from "./ZazaBuddy";

export function Sidebar() {
  const { profile, user } = useAuth();
  const name = (profile?.nickname ?? "").trim();
  const email = profile?.email || user?.email || "";

  return (
    <aside className="sidebar" aria-label="Primary navigation">
      <div className="sidebar__doodles" aria-hidden="true">
        <StarDoodle size={34} className="sd sd-1" />
        <PlanetDoodle size={44} className="sd sd-2" />
        <UfoDoodle size={40} className="sd sd-3" />
        <SunflowerDoodle size={52} className="sd sd-4" />
      </div>
      <div className="sidebar__brand">
        <Logo tone="light" />
      </div>

      <p className="nav__label">Your space</p>
      <nav className="nav">
        {NAV_ITEMS.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === "/"}
            className={({ isActive }) => `nav__link ${isActive ? "is-active" : ""}`.trim()}
          >
            <item.icon aria-hidden="true" />
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>

      <ZazaSide />

      <div className="sidebar__footer">
        <p className="sidebar__motto">
          Your space,
          <br />
          <em>at your pace.</em>
        </p>
        <Link to="/profile" className="user-card">
          <Avatar name={name} size={40} tone="ivory" />
          <span className="user-card__text">
            <span className="user-card__name">{name || "Your profile"}</span>
            <span className="user-card__meta">{email || "Personal space"}</span>
          </span>
          <ChevronRight size={16} aria-hidden="true" className="user-card__chevron" />
        </Link>
      </div>
    </aside>
  );
}
