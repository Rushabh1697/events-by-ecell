"use client";
import { useState, useEffect } from "react";
import { openTeam, saveTeam, payTeam, refreshTeam } from "./actions";
import { tracks, choose, phonePattern, validate, type Team } from "./rules";
import { sound } from "../effects";

export default function Form({
  practice,
  teams,
  ready,
}: {
  practice: boolean;
  teams: { name: string; size: number }[];
  ready: boolean;
}) {
  const [name, setName] = useState(practice ? "Demo Team" : ""),
    [code, setCode] = useState(""),
    [team, setTeam] = useState<Team | null>(null);
  const [step, setStep] = useState(0),
    [size, setSize] = useState(2),
    [names, setNames] = useState<string[]>([]),
    [phone, setPhone] = useState(""),
    [email, setEmail] = useState(""),
    [track, setTrack] = useState("");
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [returned, setReturned] = useState(false);
  useEffect(
    () => setReturned(new URLSearchParams(location.search).has("return")),
    [],
  );
  const entry = { members: names.slice(0, size), phone, email, track };
  function load(data: Team) {
    setTeam(data);
    const r = data.response;
    setNames(
      r
        ? [
            ...r.members,
            ...data.original.filter((n) => !r.members.includes(n)),
          ].slice(0, data.original.length)
        : data.original,
    );
    setSize(r?.members.length ?? data.original.length);
    setPhone(r?.phone ?? "");
    setEmail(r?.email ?? "");
    setTrack(r?.track ?? "");
    setStep(r ? 3 : 1);
    if (data.status === "Confirmed") sound(4, 4, true);
    else sound(1, 4);
  }
  async function forward() {
    setError("");
    setBusy(true);
    try {
      if (!team) {
        if (practice) {
          if (code !== "4242") return setError("Use 4242 for the demo team.");
          load({
            original: ["Asha Rao", "Kabir Shah", "Mira Sen", "Dev Kapoor"],
            revision: 0,
            response: null,
          });
          setEmail("demo@example.test");
          setPhone("9000000000");
          return;
        }
        const result = await openTeam(name, code);
        if (!result)
          return setError(
            "Check your team and four-digit code. After five incorrect attempts, wait 15 minutes.",
          );
        load(result);
        return;
      }
      if (step === 1) {
        if (!validate({ ...entry, track: tracks[0] }, team.original.length))
          return setError(
            "Enter a valid email, mobile number and a different full name for each participant.",
          );
        sound(2, 4);
        setStep(2);
        return;
      }
      if (step === 2) {
        const message = practice
          ? ""
          : await saveTeam(name, code, team.revision, entry);
        if (message) return setError(message);
        setTeam({ ...team, revision: team.revision + 1, response: entry });
        setStep(3);
        sound(3, 4);
        return;
      }
      if (practice) {
        setTeam({ ...team, status: "Confirmed" });
        sound(4, 4, true);
        return;
      }
      if (team.status === "Pending") {
        const result = await refreshTeam(name, code);
        if (result) load(result);
        return;
      }
      const payment = await payTeam(name, code, team.revision);
      if (!payment) {
        const result = await openTeam(name, code);
        if (result) load(result);
        return setError(
          "Payment unavailable or roster changed. Check the latest status.",
        );
      }
      const form = document.createElement("form");
      form.method = "POST";
      form.action = payment.url;
      for (const [key, value] of Object.entries(payment.fields)) {
        const input = document.createElement("input");
        input.type = "hidden";
        input.name = key;
        input.value = value;
        form.append(input);
      }
      document.body.append(form);
      form.submit();
    } catch {
      setError(
        "Could not connect. Reopen your team to check the latest status.",
      );
    } finally {
      setBusy(false);
    }
  }
  const paid = team?.status === "Confirmed",
    pending = team?.status === "Pending";
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!busy) void forward();
      }}
    >
      {practice && (
        <p>
          Demo only · Changes reset on reload. No real payment or registration.
        </p>
      )}
      <div className="meter">
        {["Team", "Members", "Track", "Payment"].map((label, i) => (
          <span
            key={label}
            aria-current={step === i ? "step" : undefined}
            className={step >= i ? "lit" : ""}
          >
            {label}
          </span>
        ))}
      </div>
      <fieldset key={step} disabled={busy}>
        {!team ? (
          <>
            <h2>Find your team</h2>
            <p>
              {practice
                ? "Use code 4242 to try the form."
                : returned
                  ? "Reopen your team to check your payment."
                  : "Use the private code your organiser shared with your team."}
            </p>
            <label>
              Registered team
              <select
                required
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setCode("");
                }}
              >
                <option value="">Select one of {teams.length} teams</option>
                {teams.map((t) => (
                  <option key={t.name} value={t.name}>
                    {t.name} · {t.size} members
                  </option>
                ))}
              </select>
            </label>
            <label>
              Team code
              <input
                type="password"
                inputMode="numeric"
                pattern="[0-9]{4}"
                maxLength={4}
                minLength={4}
                autoComplete="off"
                required
                value={code}
                placeholder="Enter your 4-digit code"
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              />
            </label>
          </>
        ) : (
          <>
            <h2>{name}</h2>
            {step === 1 ? (
              <>
                <p>
                  Select how many people are attending, including your leader.
                  Your registered limit is {team.original.length}.
                </p>
                <div className="counts">
                  {[2, 3, 4].map((n) => (
                    <button
                      type="button"
                      key={n}
                      disabled={n > team.original.length}
                      aria-pressed={size === n}
                      onClick={() => setSize(n)}
                    >
                      {n} people
                    </button>
                  ))}
                </div>
                <p>
                  Choose another member to swap places, or type a replacement’s
                  name.
                </p>
                {entry.members.map((member, i) => (
                  <div key={i} className="roster-row">
                    <label>
                      {i === 0 ? "Team leader" : "Member " + (i + 1)}
                      <input
                        required
                        maxLength={100}
                        value={member}
                        placeholder="Full name"
                        onChange={(e) =>
                          setNames(
                            names.map((v, j) => (i === j ? e.target.value : v)),
                          )
                        }
                      />
                    </label>
                    <select
                      aria-label={"Swap member " + (i + 1)}
                      value=""
                      onChange={(e) =>
                        setNames(choose(names, i, e.target.value))
                      }
                    >
                      <option value="" disabled>
                        Swap ↔
                      </option>
                      {Array.from(new Set([...team.original, ...names]))
                        .filter((n) => n && n !== member)
                        .map((n) => (
                          <option key={n}>{n}</option>
                        ))}
                    </select>
                  </div>
                ))}
                <label>
                  Leader’s mobile number
                  <input
                    type="tel"
                    autoComplete="tel"
                    required
                    pattern={phonePattern}
                    title="10-digit Indian mobile number, optionally prefixed with +91"
                    placeholder="10-digit mobile number"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                </label>
                <label>
                  Leader’s email
                  <input
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </label>
              </>
            ) : step === 2 ? (
              <>
                <p>Choose your hackathon track</p>
                {tracks.map((t) => (
                  <label className="track" key={t}>
                    <input
                      type="radio"
                      required
                      name="track"
                      checked={track === t}
                      onChange={() => setTrack(t)}
                    />
                    {t}
                  </label>
                ))}
                <p>Confirming {size} participants</p>
                <ol>
                  {entry.members.map((n) => (
                    <li key={n}>{n}</li>
                  ))}
                </ol>
              </>
            ) : (
              <>
                <h3>
                  {practice
                    ? paid
                      ? "Simulated payment complete"
                      : "Demo roster ready"
                    : paid
                      ? "Payment confirmed"
                      : pending
                        ? "Verifying payment"
                        : team.status === "Review"
                          ? "Payment under review"
                          : "Roster saved"}
                </h3>
                <p>
                  {track} · {size} participants
                </p>
                <ol>
                  {entry.members.map((n, i) => (
                    <li key={n}>
                      {n}
                      {!i && " · Leader"}
                    </li>
                  ))}
                </ol>
                <p>
                  {email} · {phone}
                </p>
                {!practice && !team.status && !ready && (
                  <p>
                    Payment is still due. Return with your code when PayU
                    checkout opens.
                  </p>
                )}
                {pending && (
                  <p>
                    Check the status before trying again. If it stays pending,
                    contact the organiser.
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setError("");
                    setStep(1);
                  }}
                >
                  Edit roster
                </button>
              </>
            )}
          </>
        )}
        <div className="fee">
          <span>{practice ? "Simulated fee" : "Team fee · PayU"}</span>
          <strong>₹1,000 {paid ? "paid" : ""}</strong>
        </div>
        {error && <p role="alert">{error}</p>}
        <div className="buttons">
          {team && (
            <button
              type="button"
              onClick={() => {
                setError("");
                if (step === 2) setStep(1);
                else if (practice) location.reload();
                else location.replace("/singularity-hack");
              }}
            >
              {step === 2 ? "Back" : practice ? "Reset demo" : "Close team"}
            </button>
          )}
          {(step !== 3 ||
            pending ||
            (!team?.status && (practice || ready))) && (
            <button className="advance" type="submit">
              {busy
                ? "Please wait…"
                : [
                    "Open team →",
                    "Choose track →",
                    "Save roster →",
                    practice
                      ? "Simulate payment →"
                      : pending
                        ? "Check payment"
                        : "Pay ₹1,000 →",
                  ][step]}
            </button>
          )}
        </div>
      </fieldset>
    </form>
  );
}
