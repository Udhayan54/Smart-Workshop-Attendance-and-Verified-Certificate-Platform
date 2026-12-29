import { Link } from 'react-router-dom';
import { Award } from 'lucide-react';

export function Footer() {
  const year = new Date().getFullYear();

  return (
    <footer className="no-print border-t border-surface-gray bg-white">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2 lg:col-span-1">
            <Link to="/" className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-teal-deep text-white">
                <Award className="h-4 w-4 text-accent" />
              </div>
              <span className="text-base font-bold tracking-tight text-teal-deep">
                Smart Workshop
              </span>
            </Link>
            <p className="mt-3 max-w-xs text-sm leading-relaxed text-teal-muted">
              Register. Attend. Get Certified. Discover workshops, verify QR-based attendance, and
              share tamper-evident digital certificates.
            </p>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-teal-deep">Platform</h3>
            <ul className="mt-3 space-y-2 text-sm text-teal-muted">
              <li>
                <Link to="/workshops" className="transition-colors hover:text-accent">
                  Browse Workshops
                </Link>
              </li>
              <li>
                <Link to="/verify-certificate" className="transition-colors hover:text-accent">
                  Verify Certificate
                </Link>
              </li>
              <li>
                <Link to="/signup" className="transition-colors hover:text-accent">
                  Register
                </Link>
              </li>
              <li>
                <Link to="/login" className="transition-colors hover:text-accent">
                  Login
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-teal-deep">Resources</h3>
            <ul className="mt-3 space-y-2 text-sm text-teal-muted">
              <li>
                <Link to="/about" className="transition-colors hover:text-accent">
                  About Us
                </Link>
              </li>
              <li>
                <Link to="/faq" className="transition-colors hover:text-accent">
                  FAQ
                </Link>
              </li>
              <li>
                <Link to="/contact" className="transition-colors hover:text-accent">
                  Contact Us
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-teal-deep">Legal</h3>
            <ul className="mt-3 space-y-2 text-sm text-teal-muted">
              <li>
                <Link to="/privacy" className="transition-colors hover:text-accent">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link to="/terms" className="transition-colors hover:text-accent">
                  Terms &amp; Conditions
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-center justify-between gap-2 border-t border-surface-gray pt-6 text-xs text-teal-muted sm:flex-row">
          <p>© {year} Smart Workshop Attendance and Verified Certificate Platform.</p>
          <p className="font-medium text-teal-deep">Register. Attend. Get Certified.</p>
        </div>
      </div>
    </footer>
  );
}
