"use client";
import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Volume2, VolumeX } from "lucide-react";
import { sound, muted } from "./effects";
import {
  price,
  type Show,
  type Site,
  type Booking,
  type Question,
} from "./models";
export function stepsFor(questions: Question[]) {
  const steps: Question[][] = [[]];
  for (const q of questions) {
    if (q.newStep) steps.push([]);
    steps[steps.length - 1].push(q);
  }
  return steps;
}
export function Registration({
  event,
  data,
  busy,
  submit,
}: {
  event: Show;
  data: Site;
  busy: boolean;
  submit: (values: Record<string, unknown>) => void;
}) {
  const [index, setIndex] = useState(0),
    [silent, mute] = useState(false);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [contact, setContact] = useState({ name: "", phone: "" });
  const steps = stepsFor(event.questions),
    review = index === steps.length;
  useEffect(() => mute(muted()), []);
  function toggle() {
    try {
      localStorage.setItem("ec-muted", silent ? "no" : "yes");
    } catch {}
    mute(!silent);
    if (silent) sound(index, steps.length);
  }
  return (
    <form
      className="stack"
      onSubmit={(ev) => {
        ev.preventDefault();
        if (review) {
          submit({ ...contact, id: event.id, price: event.price, answers });
          return;
        }
        if (steps[index].some((q) => q.required && !answers[q.label]?.trim())) {
          const fields = ev.currentTarget.querySelectorAll<
            HTMLInputElement | HTMLTextAreaElement
          >("textarea,input,select");
          for (const field of fields) {
            if (field.required && !field.value.trim()) {
              field.setCustomValidity("Please enter a response.");
              field.reportValidity();
              field.oninput = () => field.setCustomValidity("");
              return;
            }
          }
          return;
        }
        if (!silent) sound(index, steps.length);
        setIndex(index + 1);
      }}
    >
      <div className="row">
        <h3>{review ? "Review & confirm" : "Registration"}</h3>
        <button
          type="button"
          onClick={toggle}
          aria-label={silent ? "Enable sounds" : "Mute sounds"}
        >
          {silent ? <VolumeX /> : <Volume2 />}
          {silent ? "Muted" : "Sound on"}
        </button>
      </div>
      <small aria-live="polite">
        Step {index + 1} of {steps.length + 1} · {data.user.email}
      </small>
      <progress value={index + 1} max={steps.length + 1} />
      <section key={index} className="step-fields stack">
        {index === 0 && (
          <>
            <label>
              Full name
              <input
                name="name"
                required
                maxLength={80}
                pattern=".*\S.*"
                value={contact.name}
                onChange={(e) =>
                  setContact({ ...contact, name: e.target.value })
                }
              />
            </label>
            <label>
              Mobile number
              <input
                name="phone"
                type="tel"
                placeholder="10-digit Indian number"
                pattern="[6-9][0-9]{9}"
                required
                value={contact.phone}
                onChange={(e) =>
                  setContact({ ...contact, phone: e.target.value })
                }
              />
            </label>
          </>
        )}
        {!review &&
          steps[index].map((q) => {
            const props = {
              required: q.required,
              value: Object.hasOwn(answers, q.label) ? answers[q.label] : "",
              onChange: (
                e: React.ChangeEvent<
                  HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
                >,
              ) => setAnswers({ ...answers, [q.label]: e.target.value }),
            };
            return (
              <label key={q.label}>
                {q.label}
                {q.required ? " *" : ""}
                {q.kind === "Choice" ? (
                  <select {...props}>
                    <option value="">Select</option>
                    {q.options.split(",").map((o, j) => (
                      <option key={j}>{o.trim()}</option>
                    ))}
                  </select>
                ) : q.kind === "Paragraph" ? (
                  <textarea {...props} maxLength={2000} />
                ) : (
                  <input {...props} maxLength={2000} />
                )}
              </label>
            );
          })}
        {review && (
          <div className="summary">
            <p>
              {contact.name} · {contact.phone}
            </p>
            {event.questions.map((q) => (
              <p key={q.label}>
                {q.label} — {answers[q.label] || "—"}
              </p>
            ))}
            <b>Total · {price(event.price)}</b>
          </div>
        )}
      </section>
      {data.user.demo && (
        <small>
          Demo only. Use fictional details. No money will be collected.
        </small>
      )}
      <div className="row">
        {index > 0 && (
          <button
            type="button"
            disabled={busy}
            onClick={() => setIndex(index - 1)}
          >
            <ArrowLeft />
            Back
          </button>
        )}
        <button
          className="pill accent"
          disabled={
            busy || (review && !!event.price && data.pay === "Disabled")
          }
        >
          {!review
            ? "Continue"
            : !event.price
              ? "Get free ticket"
              : data.pay === "Disabled"
                ? "Payments unavailable"
                : data.user.demo
                  ? "Simulate booking"
                  : "Pay " + price(event.price) + " via " + data.pay}
          <ArrowRight />
        </button>
      </div>
    </form>
  );
}
export function Confirmation({ bookings }: { bookings: Booking[] }) {
  const [reveal, setReveal] = useState(false);
  useEffect(() => {
    let id: string | null = null;
    try {
      id = sessionStorage.getItem("ec-order");
    } catch {
      return;
    }
    if (
      !id ||
      !bookings.some(
        (b) =>
          b.id === id &&
          b.state === "Confirmed" &&
          b.ticket &&
          b.status === "Valid",
      )
    )
      return;
    if (muted() || sound(1, 1, true, false))
      sessionStorage.removeItem("ec-order");
    else {
      // A newly constructed context can be suspended briefly even when autoplay is allowed.
      const timer = window.setTimeout(() => {
        if (sessionStorage.getItem("ec-order") !== id) return;
        if (muted() || sound(1, 1, true, false))
          sessionStorage.removeItem("ec-order");
        else setReveal(true);
      }, 350);
      return () => window.clearTimeout(timer);
    }
  }, [bookings]);
  if (!reveal) return null;
  function finish(play: boolean) {
    if (play) sound(1, 1, true);
    sessionStorage.removeItem("ec-order");
    setReveal(false);
  }
  return (
    <div className="panel row">
      <h3>Ticket confirmed!</h3>
      <button className="pill accent" onClick={() => finish(true)}>
        <Volume2 />
        Play celebration
      </button>
      <button onClick={() => finish(false)}>Dismiss</button>
    </div>
  );
}
