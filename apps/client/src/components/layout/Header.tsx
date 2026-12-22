import "./Header.css";
import { useEffect, useState } from "react";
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

export function Header() {
  const [open, setOpen] = useState(false);
  const [mobileExpanded, setMobileExpanded] = useState<string | null>(null);
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  const location = useLocation();

  useEffect(() => {
    setOpen(false);
    setMobileExpanded(null);
    setOpenDropdown(null);
  }, [location.pathname]);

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
          <NavLink
            to={registerTo}
            className={({ isActive }: NavLinkRenderProps) => (isActive ? "nav-link nav-link--account active" : "nav-link nav-link--account")}
            onClick={() => trackClick("register_interest_header")}
          >
            Register interest
          </NavLink>
          <a href={signInHref} className="nav-link" onClick={() => trackClick("portal_sign_in_header")}>
            Sign in
          </a>
        </nav>
        <div className="header-actions">
          <Link
            to={registerHref({ from: "header_advisor" })}
            className="button button--small button--primary"
            onClick={() => trackClick("speak_to_advisor_header")}
          >
            Speak to an advisor <ArrowRight size={15} />
          </Link>
          <button className="mobile-menu-button" onClick={() => setOpen((value) => !value)} aria-label="Toggle navigation" aria-expanded={open}>
            {open ? <X /> : <Menu />}
          </button>
        </div>
      </div>
      {open && (
        <div className="mobile-nav">
          {navItems.map((item) =>
            item.children ? (
              <div key={item.label} className="mobile-nav-group">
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
              <NavLink key={item.to} to={item.to} end={item.to === "/"} onClick={() => trackClick("nav_click", item.to)}>{item.label}<ChevronRight size={18} /></NavLink>
            )
          )}
          <NavLink to="/contact" onClick={() => trackClick("nav_click", "/contact")}>Contact<ChevronRight size={18} /></NavLink>
          <NavLink to={registerTo} onClick={() => trackClick("register_interest_header")}>
            Register interest<ChevronRight size={18} />
          </NavLink>
          <a href={signInHref} onClick={() => trackClick("portal_sign_in_header")}>
            Sign in<ChevronRight size={18} />
          </a>
          <Link to="/contact" className="button button--primary" onClick={() => trackClick("choose_why_header")}>Choose why you’re here <ArrowRight size={16} /></Link>
        </div>
      )}
    </header>
  );
}
