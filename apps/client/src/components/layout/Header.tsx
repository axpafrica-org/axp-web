import "./Header.css";
import { useEffect, useState, type CSSProperties } from "react";
import { NavLink, useLocation, type NavLinkRenderProps } from "react-router-dom";
import { ChevronDown, ChevronRight, Menu, X, ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { navItems } from "@/data/nav";
import { registerHref } from "@/lib/register-link";
import { portalHref } from "@/lib/portal";
import { trackClick } from "@/lib/track";
import { BrandMark } from "./BrandMark";

const registerTo = registerHref({ from: "header" });
// Existing customers follow their HomeReady progress in the customer portal.
const signInHref = portalHref("/sign-in");

// The phone menu stays on the page while it slides away. Keep this in step with
// the mobile-nav-close duration in Header.css.
const MENU_CLOSE_MS = 300;

/** Position in the phone menu; Header.css turns it into the stagger delay. */
const stagger = (index: number) => ({ "--i": index }) as CSSProperties;

export function Header() {
  const [menu, setMenu] = useState<"closed" | "open" | "closing">("closed");
  const [mobileExpanded, setMobileExpanded] = useState<string | null>(null);
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  const location = useLocation();

  useEffect(() => {
    setMenu((value) => (value === "open" ? "closing" : value));
    setOpenDropdown(null);
  }, [location.pathname]);

  useEffect(() => {
    if (menu !== "closing") return;
    const timer = setTimeout(() => {
      setMenu("closed");
      setMobileExpanded(null);
    }, MENU_CLOSE_MS);
    return () => clearTimeout(timer);
  }, [menu]);

  useEffect(() => {
    if (!openDropdown) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenDropdown(null);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [openDropdown]);

  return (
    <header className="site-header">
      <div className="header-inner">
        <BrandMark />
        <nav className="desktop-nav" aria-label="Primary navigation">
          {navItems.map((item) =>
            item.children ? (
              <div
                key={item.label}
                className="nav-item-dropdown"
                onMouseEnter={() => setOpenDropdown(item.label)}
                onMouseLeave={() => setOpenDropdown(null)}
              >
                <button
                  type="button"
                  className={[item.to, ...item.children.map((child) => child.to)].some((to) => location.pathname === to) ? "nav-link active" : "nav-link"}
                  aria-expanded={openDropdown === item.label}
                  onClick={() => setOpenDropdown((value) => (value === item.label ? null : item.label))}
                >
                  {item.label} <ChevronDown size={13} className={openDropdown === item.label ? "nav-caret nav-caret--open" : "nav-caret"} />
                </button>
                {openDropdown === item.label && (
                  <div className="nav-dropdown-panel" role="menu">
                    {item.children.map((child) => (
                      <NavLink key={child.to} to={child.to} className={({ isActive }: NavLinkRenderProps) => (isActive ? "active" : "")} role="menuitem" onClick={() => trackClick("nav_click", child.to)}>
                        {child.label}
                      </NavLink>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === "/"}
                className={({ isActive }: NavLinkRenderProps) => (isActive ? "nav-link active" : "nav-link")}
                onClick={() => trackClick("nav_click", item.to)}
              >
                {item.label}
              </NavLink>
            )
          )}
          <NavLink
            to="/contact"
            className={({ isActive }: NavLinkRenderProps) => (isActive ? "nav-link active" : "nav-link")}
            onClick={() => trackClick("nav_click", "/contact")}
          >
            Contact
          </NavLink>
        </nav>
        <div className="header-actions">
          <a href={signInHref} className="nav-link header-sign-in" onClick={() => trackClick("portal_sign_in_header")}>
            Sign in
          </a>
          <Link to={registerTo} className="button button--small button--primary" onClick={() => trackClick("register_interest_header")}>
            Register interest <ArrowRight size={15} />
          </Link>
          <button className="mobile-menu-button" onClick={() => setMenu((value) => (value === "open" ? "closing" : "open"))} aria-label="Toggle navigation" aria-expanded={menu === "open"}>
            {menu === "open" ? <X /> : <Menu />}
          </button>
        </div>
      </div>
      {menu !== "closed" && (
        <div className="mobile-nav" data-state={menu} inert={menu === "closing"}>
          <div className="mobile-nav-panel">
            {navItems.map((item, index) =>
              item.children ? (
                <div key={item.label} className="mobile-nav-group" style={stagger(index)}>
                  <button
                    type="button"
                    className="mobile-nav-group-trigger"
                    aria-expanded={mobileExpanded === item.label}
                    onClick={() => setMobileExpanded((value) => (value === item.label ? null : item.label))}
                  >
                    {item.label}
                    <ChevronDown size={18} className={mobileExpanded === item.label ? "nav-caret nav-caret--open" : "nav-caret"} />
                  </button>
                  {mobileExpanded === item.label && (
                    <div className="mobile-nav-subgroup">
                      {item.children.map((child) => (
                        <NavLink key={child.to} to={child.to} onClick={() => trackClick("nav_click", child.to)}>{child.label}<ChevronRight size={16} /></NavLink>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <NavLink key={item.to} to={item.to} style={stagger(index)} end={item.to === "/"} onClick={() => trackClick("nav_click", item.to)}>{item.label}<ChevronRight size={18} /></NavLink>
              )
            )}
            <NavLink to="/contact" style={stagger(navItems.length)} onClick={() => trackClick("nav_click", "/contact")}>Contact<ChevronRight size={18} /></NavLink>
            <a href={signInHref} style={stagger(navItems.length + 1)} onClick={() => trackClick("portal_sign_in_header")}>
              Sign in<ChevronRight size={18} />
            </a>
            {/* Phones only: wider screens keep this button in the bar above. */}
            <Link to={registerTo} className="button button--primary" style={stagger(navItems.length + 2)} onClick={() => trackClick("register_interest_header")}>Register interest <ArrowRight size={16} /></Link>
          </div>
        </div>
      )}
    </header>
  );
}
