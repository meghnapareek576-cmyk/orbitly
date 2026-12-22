import { KeyRound, Mail } from "lucide-react";
import { DoodleNote, FootprintsDoodle, PlanetDoodle, StarDoodle, SunflowerDoodle } from "../components/Doodles";
import { Zaza } from "../components/Zaza";
import { useZazaName } from "../lib/zaza";

/**
 * Shown when VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY are missing.
 * The app does not fake sign-in: it explains the exact setup instead.
 */
export function SetupRequired() {
  const zazaName = useZazaName();

  return (
    <div className="setup">
      <div className="setup__card">
        <PlanetDoodle size={50} className="setup__doodle setup__doodle--planet" />
        <StarDoodle size={28} className="setup__doodle setup__doodle--star" />
        <SunflowerDoodle size={60} className="setup__doodle setup__doodle--flower" />
        <FootprintsDoodle size={42} className="setup__doodle setup__doodle--prints" />
        <div className="brand brand--dark setup__brand">
          <span className="brand__mark" aria-hidden="true">
            <svg viewBox="0 0 32 32" fill="none">
              {Array.from({ length: 12 }).map((_, i) => (
                <ellipse
                  key={i}
                  cx="16"
                  cy="7.8"
                  rx="2.3"
                  ry="4.2"
                  transform={`rotate(${i * 30} 16 13.6)`}
                  fill={i % 2 === 0 ? "#fbd45f" : "#f7c64a"}
                />
              ))}
              <path d="M16 20c0 4-.5 6.4-2.6 8.6" stroke="#bfe3b4" strokeWidth="1.9" strokeLinecap="round" />
              <path d="M15.4 25.4c-2.8-.4-4.2-2-4.8-2.6.5 2.4 2 3.6 4.8 3.2Z" fill="#bfe3b4" />
              <path d="M16 27.2c2.4-.3 3.6-1.6 4.1-2.1-.4 2-1.7 3-4.1 2.7Z" fill="#bfe3b4" />
              <circle cx="16" cy="13.6" r="4.3" fill="#8a5a34" />
              <circle cx="14.7" cy="12.4" r="0.9" fill="#e0ad74" />
              <circle cx="17.2" cy="14.6" r="0.9" fill="#e0ad74" />
              <path
                d="M26 4.6c.7 3.6 2.4 5.3 6 6-3.6.7-5.3 2.4-6 6-.7-3.6-2.4-5.3-6-6 3.6-.7 5.3-2.4 6-6Z"
                transform="translate(-2 -1) scale(0.5)"
                fill="#fbe4a4"
              />
            </svg>
          </span>
          <span className="brand__text">
            <span className="brand__name">ORBITLY</span>
            <span className="brand__sub">Your space, at your pace.</span>
          </span>
        </div>

        <div className="setup__hero">
          <div className="setup__hero-text">
            <p className="eyebrow">
              <KeyRound size={14} aria-hidden="true" />
              Setup needed
            </p>
            <h1 className="setup__title">
              Connect your <em>Supabase project.</em>
            </h1>
            <p className="setup__lead">
              Sign-in, accounts and onboarding are built and ready. This app has no Supabase keys yet,
              so it cannot create real accounts. Nothing here is faked: add the keys below and the
              doors open for real.
            </p>
          </div>
          <div className="setup__zaza">
            <Zaza pose="encourage" size={132} className="setup__zaza-art" />
            <div className="zaza-bubble zaza-bubble--small">
              <p className="zaza-bubble__text">
                {zazaName} here! Add the keys and I will move in properly.
              </p>
            </div>
          </div>
        </div>

        <ol className="setup__steps">
          <li>
            <span className="setup__num">01</span>
            <div>
              <h2>Create a Supabase project</h2>
              <p>
                Sign in at <strong>supabase.com</strong> and create a project. Wait until the
                database is ready.
              </p>
            </div>
          </li>
          <li>
            <span className="setup__num">02</span>
            <div>
              <h2>Run the database schema</h2>
              <p>
                Open <strong>SQL Editor</strong> in your project. Paste the contents of{" "}
                <code>supabase/schema.sql</code> and run it. It creates every table, turns on Row
                Level Security and adds the private vision board bucket.
              </p>
            </div>
          </li>
          <li>
            <span className="setup__num">03</span>
            <div>
              <h2>Add your keys</h2>
              <p>
                Copy <code>.env.example</code> to <code>.env.local</code>. Paste the{" "}
                <strong>Project URL</strong> and the <strong>anon / publishable key</strong> from{" "}
                <em>Project Settings → API</em>.
              </p>
              <pre className="setup__code">
                {"VITE_SUPABASE_URL=https://your-project-ref.supabase.co\nVITE_SUPABASE_ANON_KEY=your-anon-or-publishable-key"}
              </pre>
            </div>
          </li>
          <li>
            <span className="setup__num">04</span>
            <div>
              <h2>Restart and reload</h2>
              <p>
                Stop the dev server, start it again, then reload this page. In Supabase, check{" "}
                <em>Authentication → Providers → Email</em> to choose if new users must confirm
                their email first.
              </p>
            </div>
          </li>
          <li>
            <span className="setup__num">05</span>
            <div>
              <h2>Start the AI service</h2>
              <p>
                Add a free <code>GEMINI_API_KEY</code> from Google AI Studio to{" "}
                <code>.env.local</code> (server only). Run <code>bun run dev:api</code> next to{" "}
                <code>bun run dev</code>. Zaza's replies come from Zaza AI through this backend;
                the key never reaches the browser.
              </p>
            </div>
          </li>
        </ol>

        <DoodleNote icon="sunflower" className="setup__note">
          almost there — one small setup step at a time
        </DoodleNote>

        <p className="setup__foot">
          <Mail size={14} aria-hidden="true" />
          Use only the anon / publishable key in the browser. Never put the service role key in
          this app.
        </p>
      </div>
    </div>
  );
}
