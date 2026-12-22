import { useEffect, useState, type ReactNode } from "react";
import type { Me } from "./shared.ts";
import {
  AnonymousAvatar,
  ChatIcon,
  CompassIcon,
  EyeIcon,
  EyeOffIcon,
  GearIcon,
  LinkIcon,
  LogoMark,
  SearchIcon,
  ShieldIcon,
} from "./Identity.tsx";
import { Dialog } from "./ui.tsx";

export const ONBOARDING_KEY = "tg-onboarding-done";

export function hasSeenOnboarding(): boolean {
  try {
    return localStorage.getItem(ONBOARDING_KEY) === "1";
  } catch {
    return true;
  }
}

export function markOnboardingDone(): void {
  try {
    localStorage.setItem(ONBOARDING_KEY, "1");
  } catch {
    // Ignore storage restrictions.
  }
}

type Ready = Extract<Me, { stage: "ready" }>;

interface Step {
  title: string;
  eyebrow: string;
  tone?: "anon" | "reveal";
  lead: string;
  visual: ReactNode;
  points: { icon: ReactNode; title: string; body: string }[];
}

export function OnboardingTour({ me, onClose, onNavigate }: {
  me: Ready;
  onClose: () => void;
  onNavigate?: (hash: string) => void;
}) {
  const [index, setIndex] = useState(0);
  const sharePath = `${location.host}/#/to/${me.linkId}`;

  const steps: Step[] = [
    {
      eyebrow: "Welcome to Touch Grass",
      title: "How to get around",
      tone: "anon",
      lead: "Everything lives in the side menu and the search bar at the top. You stay anonymous first and reveal only when you're ready.",
      visual: (
        <div className="tour-visual tour-nav-grid" aria-hidden="true">
          <div className="tour-nav-tile">
            <span className="tour-chip"><ChatIcon /></span>
            <strong>Chats</strong>
          </div>
          <div className="tour-nav-tile">
            <span className="tour-chip"><CompassIcon /></span>
            <strong>Nearby</strong>
          </div>
          <div className="tour-nav-tile">
            <span className="tour-chip"><SearchIcon /></span>
            <strong>Search</strong>
          </div>
          <div className="tour-nav-tile">
            <span className="tour-chip"><GearIcon /></span>
            <strong>Settings</strong>
          </div>
        </div>
      ),
      points: [
        {
          icon: <SearchIcon />,
          title: "Search bar at the top",
          body: "Type a friend's real name to find them, or filter your existing chats.",
        },
        {
          icon: <LogoMark size={20} />,
          title: "One list, no clutter",
          body: "Tap any chat or tab to open it. On desktop, drag the divider to resize.",
        },
      ],
    },
    {
      eyebrow: "Step 2 · Starting a chat",
      title: "Three ways to say hello",
      tone: "anon",
      lead: `When you write first, they see a made-up name like ${me.username} — never your real name or phone number.`,
      visual: (
        <div className="tour-visual tour-alias-card" aria-hidden="true">
          <AnonymousAvatar name={me.username} size={42} />
          <div>
            <strong>{me.username}</strong>
            <span>Your anonymous cover on first message</span>
          </div>
        </div>
      ),
      points: [
        {
          icon: <SearchIcon />,
          title: "Search people or invite by number",
          body: "Open Search to look up someone by name, or leave an anonymous message waiting for a phone number not on Touch Grass yet.",
        },
        {
          icon: <CompassIcon />,
          title: "Nearby",
          body: "Discover people in your city who chose to show up. You get one opening message until they reply.",
        },
        {
          icon: <LinkIcon />,
          title: "Share your personal link",
          body: `Copy ${sharePath} from Settings and share it so friends can message you anonymously.`,
        },
      ],
    },
    {
      eyebrow: "Step 3 · Chats & reveal",
      title: "Reply silently, reveal by choice",
      tone: "reveal",
      lead: "You stay in control of every conversation. Accepting, ignoring, or revealing who you are is always up to you.",
      visual: (
        <div className="tour-visual tour-flow" aria-hidden="true">
          <span className="tour-pill anon"><EyeOffIcon /> Anonymous</span>
          <span className="tour-arrow">→</span>
          <span className="tour-pill reveal"><EyeIcon /> Reveal</span>
        </div>
      ),
      points: [
        {
          icon: <ChatIcon />,
          title: "Requests stay private",
          body: "New messages land as requests. Accept to keep chatting, or ignore silently — they are never told if you ignore them.",
        },
        {
          icon: <EyeIcon />,
          title: "Reveal or swap names",
          body: "Inside any open chat, choose Reveal to share your name, or offer to swap names together. Revealing can't be undone.",
        },
      ],
    },
    {
      eyebrow: "Step 4 · Privacy & safety",
      title: "You're in control",
      tone: "anon",
      lead: "Your phone number is never shown to anyone. Here are the controls worth knowing before you start.",
      visual: (
        <div className="tour-visual tour-safety-card" aria-hidden="true">
          <span className="tour-chip reveal"><ShieldIcon /></span>
          <div>
            <strong>Silent safety controls</strong>
            <span>Block or report from any chat's menu (⋯)</span>
          </div>
        </div>
      ),
      points: [
        {
          icon: <GearIcon />,
          title: "Settings → Privacy",
          body: "Toggle whether friends can find you by name or phone number, and whether your city distance is visible.",
        },
        {
          icon: <ShieldIcon />,
          title: "Report or block anytime",
          body: "Neither action notifies the other person. Chats are only reviewed if someone reports a conversation.",
        },
      ],
    },
  ];

  const last = steps.length - 1;
  const step = steps[index]!;

  const finish = (hash?: string) => {
    markOnboardingDone();
    onClose();
    if (hash) {
      if (onNavigate) onNavigate(hash);
      else location.hash = hash;
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") setIndex((i) => Math.min(last, i + 1));
      if (e.key === "ArrowLeft") setIndex((i) => Math.max(0, i - 1));
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [last]);

  return (
    <Dialog title={step.title} onClose={() => finish()}>
      <div className="tour">
        <div className="tour-top">
          <span className={step.tone === "reveal" ? "tour-eyebrow reveal" : "tour-eyebrow"}>{step.eyebrow}</span>
          <span className="tour-count" aria-live="polite">{index + 1} / {steps.length}</span>
        </div>

        <p className="tour-lead">{step.lead}</p>

        {step.visual}

        <ul className="tour-points">
          {step.points.map((p) => (
            <li key={p.title}>
              <span className={step.tone === "reveal" ? "tour-point-icon reveal" : "tour-point-icon"} aria-hidden="true">
                {p.icon}
              </span>
              <div>
                <strong>{p.title}</strong>
                <p>{p.body}</p>
              </div>
            </li>
          ))}
        </ul>

        <div className="tour-dots" role="tablist" aria-label="Tour steps">
          {steps.map((s, i) => (
            <button
              key={s.title}
              type="button"
              role="tab"
              aria-selected={i === index}
              aria-label={`Step ${i + 1}: ${s.title}`}
              className={i === index ? "tour-dot active" : "tour-dot"}
              onClick={() => setIndex(i)}
            />
          ))}
        </div>

        <div className="tour-actions">
          {index === 0 ? (
            <button type="button" className="quiet" onClick={() => finish()}>Skip tour</button>
          ) : (
            <button type="button" className="second" onClick={() => setIndex((i) => i - 1)}>Back</button>
          )}
          <div className="tour-actions-right">
            {index < last ? (
              <button type="button" className="main" onClick={() => setIndex((i) => i + 1)}>Next</button>
            ) : (
              <>
                <button type="button" className="second" onClick={() => finish("/search")}>Search people</button>
                <button type="button" className="main" onClick={() => finish()}>Get started</button>
              </>
            )}
          </div>
        </div>

        {index === last && (
          <p className="hint tour-foot">You can replay this guide anytime in Settings → Safety &amp; help.</p>
        )}
      </div>
    </Dialog>
  );
}
