import { useCallback, useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { MobileDrawer, MobileHeader } from "../components/MobileNav";
import { Sidebar } from "../components/Sidebar";
import { ZazaToast } from "../components/ZazaToast";

export function AppLayout() {
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();

  const closeMenu = useCallback(() => setMenuOpen(false), []);

  // Close the drawer and return to the top whenever the route changes.
  useEffect(() => {
    setMenuOpen(false);
    window.scrollTo({ top: 0 });
  }, [location.pathname]);

  return (
    <div className="app">
      <Sidebar />
      <MobileHeader open={menuOpen} onOpen={() => setMenuOpen(true)} />
      <MobileDrawer open={menuOpen} onClose={closeMenu} />
      <main className="main">
        <div className="main__inner" key={location.pathname}>
          <Outlet />
        </div>
      </main>
      <ZazaToast />
    </div>
  );
}
