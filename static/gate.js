// Loaded AFTER script.js. Gate popup, guest mode, logout-on-tab-close, NGO sign-up details,
// volunteer application history, role-based screens.
(() => {
  const $ = (id) => document.getElementById(id);
  const _fetch = window.fetch.bind(window);
  const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const gate = $("auth-gate"), badge = $("session-badge"), skip = $("skip-auth-btn");
  const regBtn = $("open-ngo-modal-btn"), adminSection = $("admin-section"), switchBtn = $("switch-account-btn");
  const authForm = $("auth-form");
  let role = null;

  // ---------- fetch wrapper: NGO sign-up goes to the detailed route; mark this tab as logged in ----------
  const list = (id) => $(id).value.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  function collectNgo() {
    return {
      name: $("x-name").value.trim(), location: $("x-location").value.trim(), phone: $("x-phone").value.trim(),
      sdg_goal: $("x-sdg").value.trim(), hours_per_week: Number($("x-hours").value),
      interests: list("x-interests"), skills: list("x-skills"), availability: list("x-availability"),
      description: $("x-description").value.trim(), proof: $("x-proof").value.trim(),
      contact: $("x-contact").value.trim(), verification_code: $("x-code").value.trim(),
    };
  }
  window.fetch = async (url, init) => {
    let target = String(url), opts = init;
    if (target.endsWith("/api/auth/register") && init && init.body) {
      try {
        const b = JSON.parse(init.body);
        if (b.role === "ngo") {
          target = "/api/auth/register-ngo";
          opts = { ...init, body: JSON.stringify({ ...b, ...collectNgo() }) };
        }
      } catch (e) { /* ignore */ }
    }
    const res = await _fetch(target, opts);
    if (res.ok && /\/api\/auth\/(login|register|register-ngo)$/.test(target)) sessionStorage.setItem("tabAuth", "1");
    return res;
  };

  // ---------- gate header + guest button ----------
  const brand = document.createElement("div");
  brand.className = "gate-brand";
  brand.innerHTML = "<h1>Volunteer &amp; NGO Matchmaker</h1><p>Log in, register, or look around as a guest.</p>";
  gate.prepend(brand);
  skip.textContent = "Continue as Guest \u2192";

  // ---------- extra NGO details shown when an NGO registers ----------
  const extra = document.createElement("div");
  extra.id = "ngo-extra";
  extra.className = "hidden";
  extra.innerHTML = `
    <p class="muted small-text">To confirm you are a real NGO, add the same details volunteers will see. All fields are required.</p>
    <label for="x-name">NGO Name</label><input id="x-name" type="text" maxlength="100" placeholder="Care &amp; Grow Foundation">
    <label for="x-location">Location / Area</label><input id="x-location" type="text" maxlength="100" placeholder="Peenya or Remote">
    <label for="x-phone">Contact Phone Number</label><input id="x-phone" type="text" placeholder="+91 98450 00000">
    <label for="x-sdg">Primary SDG / Focus</label><input id="x-sdg" type="text" maxlength="30" value="SDG 17">
    <label for="x-hours">Hours / Week Needed</label><input id="x-hours" type="number" min="1" max="40" value="4">
    <label for="x-interests">Work Areas (comma-separated)</label><input id="x-interests" type="text" placeholder="teaching, tree-planting, animal-care">
    <label for="x-skills">Skills Needed (comma-separated)</label><input id="x-skills" type="text" placeholder="photography, first-aid">
    <label for="x-availability">Availability Needed (comma-separated)</label><input id="x-availability" type="text" placeholder="weekends, thursday, remote">
    <label for="x-description">Describe Your Work</label><input id="x-description" type="text" minlength="10" maxlength="500" placeholder="Volunteer roles, activities and goals...">
    <label for="x-proof">Registration Number or Website (proof)</label><input id="x-proof" type="text" placeholder="e.g. 80G/12A number or https://yourngo.org">
    <label for="x-contact">NGO Contact Email</label>
    <div class="verify-row"><input id="x-contact" type="email" placeholder="contact@yourngo.org"><button type="button" id="x-send" class="btn secondary">Send Code</button></div>
    <p id="x-hint" class="muted small-text"></p>
    <label for="x-code">6-Digit Verification Code</label><input id="x-code" type="text" maxlength="6" inputmode="numeric" pattern="[0-9]{6}" placeholder="Enter 6-digit code">`;
  authForm.querySelector(".actions").before(extra);

  function syncNgoFields() {
    const on = $("role-ngo-btn").classList.contains("active") && $("tab-register").classList.contains("active");
    extra.classList.toggle("hidden", !on);
    extra.querySelectorAll("input").forEach((i) => { i.required = on; });
  }
  ["role-volunteer-btn", "role-ngo-btn", "tab-login", "tab-register"].forEach((id) => $(id).addEventListener("click", syncNgoFields));
  syncNgoFields();

  $("x-send").addEventListener("click", async () => {
    const r = await _fetch("/api/ngos/send-code", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: $("x-contact").value.trim() }),
    });
    const d = await r.json();
    $("x-hint").textContent = r.ok ? `Verification code: ${d.demo_code} (expires in ${d.expires_in_minutes} mins)` : (d.error || "Could not send code.");
  });

  // ---------- dashboard lock notice (guests and volunteers) ----------
  const lock = document.createElement("div");
  lock.id = "admin-lock";
  lock.innerHTML = "<p><strong>This dashboard is for NGO accounts.</strong> Log in as an NGO to review applicants, update their status and mark attendance.</p>";
  const lockBtn = document.createElement("button");
  lockBtn.type = "button";
  lockBtn.className = "btn primary";
  lockBtn.textContent = "Log in as an NGO";
  lockBtn.addEventListener("click", () => { gate.classList.remove("hidden"); $("role-ngo-btn").click(); });
  lock.appendChild(lockBtn);
  adminSection.prepend(lock);

  // ---------- volunteer: My Applications history ----------
  const hist = document.createElement("section");
  hist.id = "history-section";
  hist.className = "panel browse-section hidden";
  hist.innerHTML = `<div class="results-header"><div><h2>My Applications</h2>
    <p class="muted">Everything you applied for and what each NGO decided.</p></div>
    <button type="button" id="refresh-history-btn" class="btn secondary">Refresh</button></div><div id="history-body"></div>`;
  adminSection.before(hist);
  const LABEL = { Pending: ["Under review", "pending"], Accepted: ["Accepted", "accepted"], Flagged: ["Rejected", "rejected"] };

  async function loadHistory() {
    const body = $("history-body");
    const r = await _fetch("/api/my/applications");
    if (!r.ok) { body.innerHTML = ""; return; }
    const apps = await r.json();
    body.innerHTML = apps.length
      ? `<div class="table-wrap"><table><thead><tr><th>NGO</th><th>Applied on</th><th>Event date</th><th>Status</th></tr></thead><tbody>${apps.map((a) => {
          const [text, cls] = LABEL[a.status] || [a.status, "pending"];
          return `<tr><td><strong>${esc(a.ngo_name)}</strong></td><td>${esc((a.submitted_at || "").slice(0, 10))}</td><td>${esc(a.event_date || "-")}</td><td><span class="status-badge ${cls}">${esc(text)}</span></td></tr>`;
        }).join("")}</tbody></table></div>`
      : `<p class="muted">You haven't applied anywhere yet. Use "Express Interest" on an NGO above.</p>`;
  }
  $("refresh-history-btn").addEventListener("click", loadHistory);

  // ---------- header buttons ----------
  const nav = document.querySelector(".nav-actions");
  const histBtn = document.createElement("button");
  histBtn.type = "button";
  histBtn.className = "btn secondary hidden";
  histBtn.textContent = "My Applications";
  histBtn.addEventListener("click", () => { hist.scrollIntoView({ behavior: "smooth" }); loadHistory(); });
  const logoutBtn = document.createElement("button");
  logoutBtn.type = "button";
  logoutBtn.className = "btn secondary hidden";
  logoutBtn.textContent = "Log out";
  nav.append(histBtn, logoutBtn);

  function toast(msg) {
    const t = document.createElement("div");
    t.className = "toast";
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2800);
  }

  function applyRole(user) {
    role = user ? user.role : null;
    regBtn.classList.toggle("hidden", role !== "ngo");
    adminSection.classList.toggle("locked", role !== "ngo");
    hist.classList.toggle("hidden", role !== "volunteer");
    histBtn.classList.toggle("hidden", role !== "volunteer");
    logoutBtn.classList.toggle("hidden", !user);
    switchBtn.textContent = user ? "Switch Account" : "Log in / Sign up";
  }

  async function refresh() {
    const data = await (await _fetch("/api/session")).json();
    applyRole(data.user);
    const open = !data.user && !sessionStorage.getItem("guest");
    gate.classList.toggle("hidden", !open);
    if (!data.user && !open && badge.textContent !== "Guest Mode") badge.textContent = "Guest Mode";
    if (role === "volunteer") loadHistory();
    return data;
  }

  skip.addEventListener("click", () => {
    sessionStorage.setItem("guest", "1");
    badge.textContent = "Guest Mode";
    toast("Browsing as guest. Log in to apply or manage an NGO.");
  });

  logoutBtn.addEventListener("click", async () => {
    await _fetch("/api/auth/logout", { method: "POST" });
    sessionStorage.clear();
    location.reload();
  });

  // After login/register the badge text changes: refresh the screen
  new MutationObserver(() => {
    if (badge.textContent === "Guest Mode") return;
    refresh().then(() => { if (role === "ngo") $("refresh-admin-btn").click(); });
  }).observe(badge, { childList: true, characterData: true, subtree: true });

  // Reload history right after a volunteer applies
  new MutationObserver(() => { if (role === "volunteer") loadHistory(); })
    .observe($("apply-status"), { childList: true, characterData: true, subtree: true });

  // Show "Rejected" wherever the dashboard says "Flagged"
  function relabel() {
    document.querySelectorAll("#admin-apps-table-wrap option[value='Flagged']").forEach((o) => { if (o.textContent !== "Rejected") o.textContent = "Rejected"; });
    document.querySelectorAll("#admin-kpi-grid .muted").forEach((e) => { if (e.textContent === "Flagged") e.textContent = "Rejected"; });
  }
  ["admin-apps-table-wrap", "admin-kpi-grid"].forEach((id) => new MutationObserver(relabel).observe($(id), { childList: true, subtree: true }));

  // Only volunteers can express interest; guests are asked to log in first
  document.addEventListener("click", (e) => {
    const btn = e.target.closest(".apply-btn, #detail-apply-btn");
    if (!btn || role === "volunteer") return;
    e.stopImmediatePropagation();
    e.preventDefault();
    if (role === "ngo") return toast("NGO accounts can't volunteer. Use a volunteer account.");
    $("detail-modal").classList.add("hidden");
    gate.classList.remove("hidden");
    $("role-volunteer-btn").click();
    const s = $("auth-status");
    s.textContent = "Please log in or register as a volunteer to express interest.";
    s.classList.remove("error");
  }, true);

  // ---------- startup: a new tab (or reopened site) always starts logged out ----------
  (async () => {
    if (!sessionStorage.getItem("tabAuth")) {
      const d = await (await _fetch("/api/session")).json();
      if (d.user) {
        await _fetch("/api/auth/logout", { method: "POST" });
        location.reload();
        return;
      }
    }
    refresh();
  })();
})();