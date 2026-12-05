const selectedInterests = new Set();
const selectedAvailability = new Set();
const selectedSkills = new Set();
const ngoSelectedInterests = new Set();
const ngoSelectedAvailability = new Set();

let currentNgosCache = [];
let activeDetailNgo = null;
let authRole = "volunteer";
let authMode = "login";

// Elements
const authGate = document.getElementById("auth-gate");
const sessionBadge = document.getElementById("session-badge");
const switchAccountBtn = document.getElementById("switch-account-btn");
const skipAuthBtn = document.getElementById("skip-auth-btn");
const roleVolunteerBtn = document.getElementById("role-volunteer-btn");
const roleNgoBtn = document.getElementById("role-ngo-btn");
const tabLogin = document.getElementById("tab-login");
const tabRegister = document.getElementById("tab-register");
const registerNameGroup = document.getElementById("register-name-group");
const authNameInput = document.getElementById("auth-name");
const authEmailInput = document.getElementById("auth-email");
const authPasswordInput = document.getElementById("auth-password");
const authSubmitBtn = document.getElementById("auth-submit-btn");
const authForm = document.getElementById("auth-form");
const authStatus = document.getElementById("auth-status");

const oneDayDateInput = document.getElementById("one-day-date");
const calendarDayLabel = document.getElementById("calendar-day-label");
const clearDateBtn = document.getElementById("clear-date-btn");

const interestContainer = document.getElementById("interest-options");
const availabilityContainer = document.getElementById("availability-options");
const skillContainer = document.getElementById("skill-options");

const interestSearch = document.getElementById("interest-search");
const interestSubmitBtn = document.getElementById("interest-submit-btn");
const interestFeedback = document.getElementById("interest-feedback");

const availabilitySearch = document.getElementById("availability-search");
const availabilitySubmitBtn = document.getElementById("availability-submit-btn");
const availabilityFeedback = document.getElementById("availability-feedback");

const locationInput = document.getElementById("location-input");
const locationSubmitBtn = document.getElementById("location-submit-btn");
const locationFeedback = document.getElementById("location-feedback");

const skillSearch = document.getElementById("skill-search");
const skillSubmitBtn = document.getElementById("skill-submit-btn");

const maxHoursInput = document.getElementById("max-hours");
const hoursValueLabel = document.getElementById("hours-value");
const findMatchesBtn = document.getElementById("find-matches-btn");
const resetBtn = document.getElementById("reset-btn");
const resultsContainer = document.getElementById("ngo-results");
const resultsCount = document.getElementById("results-count");
const topicsBrowseList = document.getElementById("topics-browse-list");

// Detail Modal
const detailModal = document.getElementById("detail-modal");
const closeDetailModalBtn = document.getElementById("close-detail-modal-btn");
const detailTitle = document.getElementById("detail-title");
const detailMeta = document.getElementById("detail-meta");
const detailDescription = document.getElementById("detail-description");
const detailExtra = document.getElementById("detail-extra");
const detailApplyBtn = document.getElementById("detail-apply-btn");

// Apply Modal
const applyModal = document.getElementById("apply-modal");
const closeApplyModalBtn = document.getElementById("close-apply-modal-btn");
const applyForm = document.getElementById("apply-form");
const studentNameInput = document.getElementById("student-name");
const studentEmailInput = document.getElementById("student-email");
const applyNgoId = document.getElementById("apply-ngo-id");
const applySubtitle = document.getElementById("apply-ngo-subtitle");
const applyStatus = document.getElementById("apply-status");

// NGO Modal
const openNgoModalBtn = document.getElementById("open-ngo-modal-btn");
const ngoModal = document.getElementById("ngo-modal");
const closeNgoModalBtn = document.getElementById("close-ngo-modal-btn");
const ngoForm = document.getElementById("ngo-form");
const ngoInterestChips = document.getElementById("ngo-interest-chips");
const ngoAvailabilityChips = document.getElementById("ngo-availability-chips");
const sendCodeBtn = document.getElementById("send-code-btn");
const codeHint = document.getElementById("code-hint");
const ngoStatus = document.getElementById("ngo-status");

// Admin Section
const toggleAdminBtn = document.getElementById("toggle-admin-btn");
const adminSection = document.getElementById("admin-section");
const refreshAdminBtn = document.getElementById("refresh-admin-btn");
const attendanceDateInput = document.getElementById("attendance-date");
const adminKpiGrid = document.getElementById("admin-kpi-grid");
const adminNgoTableWrap = document.getElementById("admin-ngo-table-wrap");
const adminAppsTableWrap = document.getElementById("admin-apps-table-wrap");

attendanceDateInput.value = new Date().toISOString().slice(0, 10);

const NAME_REGEX = /^[A-Za-zÀ-ÖØ-öø-ÿ]+(?:[ '\-][A-Za-zÀ-ÖØ-öø-ÿ]+)*$/;

function setAuthRole(role) {
  authRole = role;
  roleVolunteerBtn.classList.toggle("active", role === "volunteer");
  roleNgoBtn.classList.toggle("active", role === "ngo");
}

function setAuthMode(mode) {
  authMode = mode;
  tabLogin.classList.toggle("active", mode === "login");
  tabRegister.classList.toggle("active", mode === "register");
  registerNameGroup.classList.toggle("hidden", mode !== "register");
  authSubmitBtn.textContent = mode === "login" ? "Login" : "Register";
  authStatus.textContent = "";
  authStatus.classList.remove("error");
}

roleVolunteerBtn.addEventListener("click", () => setAuthRole("volunteer"));
roleNgoBtn.addEventListener("click", () => setAuthRole("ngo"));
tabLogin.addEventListener("click", () => setAuthMode("login"));
tabRegister.addEventListener("click", () => setAuthMode("register"));

switchAccountBtn.addEventListener("click", () => {
  authGate.classList.toggle("hidden");
});
skipAuthBtn.addEventListener("click", () => {
  authGate.classList.add("hidden");
});

authNameInput.addEventListener("input", () => {
  authNameInput.value = authNameInput.value.replace(/[0-9]/g, "");
});

authForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  authStatus.textContent = "";
  authStatus.classList.remove("error");

  const email = authEmailInput.value.trim();
  const password = authPasswordInput.value;
  const fullName = authNameInput.value.trim();

  if (authMode === "register" && (!fullName || !NAME_REGEX.test(fullName))) {
    authStatus.textContent = "Full name must contain letters only (no numbers).";
    authStatus.classList.add("error");
    return;
  }

  const endpoint = authMode === "login" ? "/api/auth/login" : "/api/auth/register";
  const payload =
    authMode === "login"
      ? { role: authRole, email, password }
      : { role: authRole, full_name: fullName, email, password };

  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json();

  if (res.ok) {
    sessionBadge.textContent = `${data.user.full_name} (${data.user.role})`;
    studentNameInput.value = data.user.full_name;
    studentEmailInput.value = data.user.email;
    authStatus.textContent = data.message;
    setTimeout(() => authGate.classList.add("hidden"), 450);
  } else {
    authStatus.textContent = data.error || "Authentication failed.";
    authStatus.classList.add("error");
  }
});

async function checkSession() {
  const res = await fetch("/api/session");
  const data = await res.json();
  if (data.authenticated && data.user) {
    sessionBadge.textContent = `${data.user.full_name} (${data.user.role})`;
    studentNameInput.value = data.user.full_name;
    studentEmailInput.value = data.user.email;
    authGate.classList.add("hidden");
  }
}

// Calendar One-Day Picker
oneDayDateInput.addEventListener("change", () => {
  if (!oneDayDateInput.value) {
    calendarDayLabel.textContent = "Select a date to filter day opportunities";
  } else {
    const dt = new Date(oneDayDateInput.value + "T00:00:00");
    const weekday = dt.toLocaleDateString(undefined, { weekday: "long" });
    calendarDayLabel.textContent = `Showing opportunities for ${weekday} (${oneDayDateInput.value})`;
  }
  fetchMatches();
});

clearDateBtn.addEventListener("click", () => {
  oneDayDateInput.value = "";
  calendarDayLabel.textContent = "Select a date to filter day opportunities";
  fetchMatches();
});

// Chip Helpers
function setupChipToggle(container, targetSet, onChange) {
  container.addEventListener("click", (event) => {
    const chip = event.target.closest(".chip");
    if (!chip) return;
    const val = chip.dataset.value;
    if (targetSet.has(val)) {
      targetSet.delete(val);
      chip.classList.remove("selected");
    } else {
      targetSet.add(val);
      chip.classList.add("selected");
    }
    if (typeof onChange === "function") onChange();
  });
}

function filterChips(container, qRaw) {
  const q = qRaw.trim().toLowerCase();
  container.querySelectorAll(".chip").forEach((chip) => {
    const label = chip.textContent.toLowerCase();
    const val = (chip.dataset.value || "").toLowerCase();
    const ok = !q || label.includes(q) || val.includes(q);
    chip.classList.toggle("hidden-chip", !ok);
  });
}

function ensureChipExists(container, targetSet, rawTerm) {
  const term = rawTerm.trim().toLowerCase();
  if (!term) return;
  let existing = container.querySelector(`.chip[data-value="${CSS.escape(term)}"]`);
  if (!existing) {
    existing = document.createElement("button");
    existing.type = "button";
    existing.className = "chip selected";
    existing.dataset.value = term;
    existing.textContent = term;
    container.appendChild(existing);
  } else {
    existing.classList.add("selected");
  }
  targetSet.add(term);
}

interestSearch.addEventListener("input", () => filterChips(interestContainer, interestSearch.value));
availabilitySearch.addEventListener("input", () => filterChips(availabilityContainer, availabilitySearch.value));
skillSearch.addEventListener("input", () => filterChips(skillContainer, skillSearch.value));

interestSubmitBtn.addEventListener("click", async () => {
  const q = interestSearch.value.trim().toLowerCase();
  if (!q) {
    interestFeedback.textContent = "Type an interest first (or select chips below).";
    interestFeedback.classList.remove("unavailable");
    return;
  }
  ensureChipExists(interestContainer, selectedInterests, q);
  await fetchMatches();
  const hasAny = currentNgosCache.some((n) =>
    (n.interests || []).some((t) => t.toLowerCase().includes(q) || q.includes(t.toLowerCase()))
  );
  if (hasAny) {
    interestFeedback.textContent = `Showing matching groups for "${q}".`;
    interestFeedback.classList.remove("unavailable");
  } else {
    interestFeedback.textContent = `Not available / No NGOs registered yet for "${q}".`;
    interestFeedback.classList.add("unavailable");
  }
});

availabilitySubmitBtn.addEventListener("click", async () => {
  const q = availabilitySearch.value.trim().toLowerCase();
  if (!q) {
    availabilityFeedback.textContent = "Type a day or schedule first (e.g. Thursday, Friday, weekends).";
    availabilityFeedback.classList.remove("unavailable");
    return;
  }
  ensureChipExists(availabilityContainer, selectedAvailability, q);
  await fetchMatches();
  const hasAny = currentNgosCache.length > 0;
  if (hasAny) {
    availabilityFeedback.textContent = `Filtered by availability "${q}".`;
    availabilityFeedback.classList.remove("unavailable");
  } else {
    availabilityFeedback.textContent = `Not available for "${q}".`;
    availabilityFeedback.classList.add("unavailable");
  }
});

locationSubmitBtn.addEventListener("click", async () => {
  const loc = locationInput.value.trim();
  await fetchMatches();
  if (!loc) {
    locationFeedback.textContent = "Showing all locations.";
    locationFeedback.classList.remove("unavailable");
  } else if (currentNgosCache.length > 0) {
    locationFeedback.textContent = `Showing groups matching location "${loc}".`;
    locationFeedback.classList.remove("unavailable");
  } else {
    locationFeedback.textContent = `No NGOs found for location "${loc}".`;
    locationFeedback.classList.add("unavailable");
  }
});

skillSubmitBtn.addEventListener("click", async () => {
  const sk = skillSearch.value.trim().toLowerCase();
  if (!sk) return;
  ensureChipExists(skillContainer, selectedSkills, sk);
  await fetchMatches();
});

setupChipToggle(interestContainer, selectedInterests, fetchMatches);
setupChipToggle(availabilityContainer, selectedAvailability, fetchMatches);
setupChipToggle(skillContainer, selectedSkills, fetchMatches);
setupChipToggle(ngoInterestChips, ngoSelectedInterests);
setupChipToggle(ngoAvailabilityChips, ngoSelectedAvailability);

maxHoursInput.addEventListener("input", () => {
  hoursValueLabel.textContent = `${maxHoursInput.value} hrs`;
  fetchMatches();
});

findMatchesBtn.addEventListener("click", fetchMatches);

resetBtn.addEventListener("click", () => {
  selectedInterests.clear();
  selectedAvailability.clear();
  selectedSkills.clear();
  interestSearch.value = "";
  availabilitySearch.value = "";
  locationInput.value = "";
  skillSearch.value = "";
  oneDayDateInput.value = "";
  calendarDayLabel.textContent = "Select a date to filter day opportunities";
  interestFeedback.textContent = "";
  availabilityFeedback.textContent = "";
  locationFeedback.textContent = "";
  maxHoursInput.value = "10";
  hoursValueLabel.textContent = "10 hrs";
  filterChips(interestContainer, "");
  filterChips(availabilityContainer, "");
  filterChips(skillContainer, "");
  document.querySelectorAll(".chip.selected").forEach((el) => el.classList.remove("selected"));
  fetchMatches();
});

function renderCards(matches, totalCriteria) {
  resultsContainer.innerHTML = "";
  resultsCount.textContent = `${matches.length} group(s)`;

  if (matches.length === 0) {
    resultsContainer.innerHTML = `<p class="muted">No matching NGOs found. Try another interest, day (like Thursday/Friday), or location.</p>`;
    return;
  }

  matches.forEach((ngo) => {
    const card = document.createElement("article");
    card.className = "ngo-card";

    const scoreBadge =
      totalCriteria > 0 ? `<span class="score-pill">${ngo.match_score}% Match</span>` : "";

    const matchedItems = [
      ...(ngo.matched_interests || []),
      ...(ngo.matched_availability || []),
      ...(ngo.matched_skills || []),
      ...(ngo.location_matched ? [`location: ${ngo.location}`] : []),
    ];
    const matchedLine =
      matchedItems.length > 0
        ? `<p class="matched-note">Matched: ${matchedItems.join(", ")}</p>`
        : "";

    const tagsHtml = [...(ngo.interests || []), ...(ngo.availability || []), ...(ngo.skills || [])]
      .map((tag) => `<span class="tag">${tag}</span>`)
      .join("");

    const shortDesc =
      ngo.description.length > 130 ? ngo.description.slice(0, 130) + "..." : ngo.description;

    card.innerHTML = `
      <div class="ngo-top">
        <div class="ngo-title-row">
          <h3>${ngo.name}</h3>
          <span class="sdg-tag">${ngo.sdg_goal || "SDG 17"}</span>
        </div>
        ${scoreBadge}
      </div>
      <p class="ngo-meta">${ngo.location} &bull; ~${ngo.hours_per_week || 4} hrs/wk &bull; ${ngo.phone || ""}</p>
      <p class="ngo-desc">${shortDesc}</p>
      ${matchedLine}
      <div class="tags-row">${tagsHtml}</div>
      <div class="actions">
        <button type="button" class="btn secondary explore-btn" data-id="${ngo.id}">Explore Details</button>
        <button type="button" class="btn primary apply-btn" data-id="${ngo.id}" data-name="${ngo.name}">Express Interest</button>
      </div>
    `;

    resultsContainer.appendChild(card);
  });
}

async function fetchMatches() {
  const response = await fetch("/api/match", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      interests: Array.from(selectedInterests),
      availability: Array.from(selectedAvailability),
      skills: Array.from(selectedSkills),
      location: locationInput.value.trim(),
      one_day_date: oneDayDateInput.value,
      max_hours: Number(maxHoursInput.value),
    }),
  });
  const data = await response.json();
  currentNgosCache = data.matches || [];
  renderCards(currentNgosCache, data.total_criteria || 0);
}

// Browse All Topics (Even Without Typing)
async function loadTopicsCatalog() {
  const res = await fetch("/api/catalog");
  const data = await res.json();
  topicsBrowseList.innerHTML = "";

  (data.topics || []).forEach((topic) => {
    const card = document.createElement("div");
    card.className = "topic-card";

    let bodyHtml = "";
    if (!topic.ngos || topic.ngos.length === 0) {
      bodyHtml = `<div class="empty-topic">No NGOs registered yet under ${topic.label}.</div>`;
    } else {
      bodyHtml = topic.ngos
        .map(
          (n) =>
            `<div class="topic-ngo-item"><strong>${n.name}</strong> <span class="muted">(${n.location})</span></div>`
        )
        .join("");
    }

    card.innerHTML = `<h3>${topic.label} (${topic.count})</h3>${bodyHtml}`;
    topicsBrowseList.appendChild(card);
  });
}

// Explore Full Details Modal
resultsContainer.addEventListener("click", (event) => {
  const exploreBtn = event.target.closest(".explore-btn");
  if (exploreBtn) {
    const ngoId = Number(exploreBtn.dataset.id);
    const ngo = currentNgosCache.find((n) => n.id === ngoId);
    if (!ngo) return;
    activeDetailNgo = ngo;
    detailTitle.textContent = ngo.name;
    detailMeta.textContent = `${ngo.location} • ${ngo.sdg_goal || "SDG 17"} • ~${ngo.hours_per_week || 4} hrs/week`;
    detailDescription.textContent = ngo.description;
    detailExtra.innerHTML = `
      <p><strong>Phone:</strong> ${ngo.phone || "Not provided"}</p>
      <p><strong>Email:</strong> ${ngo.contact}</p>
      <p><strong>Availability:</strong> ${(ngo.availability || []).join(", ")}</p>
      <p><strong>Helpful Skills:</strong> ${(ngo.skills || []).join(", ") || "Open to all students"}</p>
    `;
    detailModal.classList.remove("hidden");
    return;
  }

  const applyBtn = event.target.closest(".apply-btn");
  if (applyBtn) {
    openApplyModal(Number(applyBtn.dataset.id), applyBtn.dataset.name);
  }
});

closeDetailModalBtn.addEventListener("click", () => detailModal.classList.add("hidden"));
detailModal.addEventListener("click", (e) => {
  if (e.target === detailModal) detailModal.classList.add("hidden");
});

detailApplyBtn.addEventListener("click", () => {
  if (!activeDetailNgo) return;
  detailModal.classList.add("hidden");
  openApplyModal(activeDetailNgo.id, activeDetailNgo.name);
});

// Volunteer Interest Modal
function openApplyModal(ngoId, ngoName) {
  applyNgoId.value = ngoId;
  applySubtitle.textContent = `Applying to: ${ngoName}`;
  applyStatus.textContent = "";
  applyStatus.classList.remove("error");
  applyModal.classList.remove("hidden");
}

closeApplyModalBtn.addEventListener("click", () => applyModal.classList.add("hidden"));
applyModal.addEventListener("click", (e) => {
  if (e.target === applyModal) applyModal.classList.add("hidden");
});

studentNameInput.addEventListener("input", () => {
  studentNameInput.value = studentNameInput.value.replace(/[0-9]/g, "");
});

applyForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const nameVal = studentNameInput.value.trim();
  const emailVal = studentEmailInput.value.trim();

  if (nameVal.length < 2 || !NAME_REGEX.test(nameVal)) {
    applyStatus.textContent = "Full name must contain letters only (no numbers).";
    applyStatus.classList.add("error");
    return;
  }

  const res = await fetch("/api/apply", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ngo_id: Number(applyNgoId.value),
      student_name: nameVal,
      student_email: emailVal,
      interests: Array.from(selectedInterests),
      skills: Array.from(selectedSkills),
      event_date: oneDayDateInput.value,
    }),
  });
  const data = await res.json();

  if (res.ok) {
    applyStatus.textContent = data.message;
    applyStatus.classList.remove("error");
    loadAdminOverview();
  } else {
    applyStatus.textContent = data.error || "Could not submit.";
    applyStatus.classList.add("error");
  }
});

// NGO Registration Modal
openNgoModalBtn.addEventListener("click", () => {
  ngoStatus.textContent = "";
  ngoStatus.classList.remove("error");
  codeHint.textContent = "";
  ngoForm.reset();
  ngoSelectedInterests.clear();
  ngoSelectedAvailability.clear();
  ngoInterestChips.querySelectorAll(".chip.selected").forEach((el) => el.classList.remove("selected"));
  ngoAvailabilityChips.querySelectorAll(".chip.selected").forEach((el) => el.classList.remove("selected"));
  ngoModal.classList.remove("hidden");
});

closeNgoModalBtn.addEventListener("click", () => ngoModal.classList.add("hidden"));
ngoModal.addEventListener("click", (e) => {
  if (e.target === ngoModal) ngoModal.classList.add("hidden");
});

sendCodeBtn.addEventListener("click", async () => {
  const email = document.getElementById("ngo-contact").value.trim();
  ngoStatus.textContent = "";
  ngoStatus.classList.remove("error");

  const res = await fetch("/api/ngos/send-code", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email }),
  });
  const data = await res.json();
  if (res.ok) {
    codeHint.textContent = `Verification code: ${data.demo_code} (expires in ${data.expires_in_minutes} mins)`;
  } else {
    ngoStatus.textContent = data.error || "Failed to send code.";
    ngoStatus.classList.add("error");
  }
});

ngoForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (ngoSelectedInterests.size === 0 || ngoSelectedAvailability.size === 0) {
    ngoStatus.textContent = "Select at least one interest and one availability chip.";
    ngoStatus.classList.add("error");
    return;
  }

  const skillsFromText = document
    .getElementById("ngo-skills-text")
    .value.split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  const payload = {
    name: document.getElementById("ngo-name").value.trim(),
    location: document.getElementById("ngo-location").value.trim(),
    phone: document.getElementById("ngo-phone").value.trim(),
    sdg_goal: document.getElementById("ngo-sdg").value.trim(),
    hours_per_week: Number(document.getElementById("ngo-hours").value),
    skills: skillsFromText,
    interests: Array.from(ngoSelectedInterests),
    availability: Array.from(ngoSelectedAvailability),
    description: document.getElementById("ngo-description").value.trim(),
    contact: document.getElementById("ngo-contact").value.trim(),
    verification_code: document.getElementById("ngo-verify-code").value.trim(),
  };

  const res = await fetch("/api/ngos", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (res.ok) {
    ngoStatus.textContent = data.message;
    ngoStatus.classList.remove("error");
    await loadTopicsCatalog();
    await fetchMatches();
    await loadAdminOverview();
  } else {
    ngoStatus.textContent = data.error || "Could not register NGO.";
    ngoStatus.classList.add("error");
  }
});

// Admin Dashboard & Attendance
toggleAdminBtn.addEventListener("click", () => {
  adminSection.scrollIntoView({ behavior: "smooth" });
  loadAdminOverview();
});
refreshAdminBtn.addEventListener("click", loadAdminOverview);
attendanceDateInput.addEventListener("change", loadAdminOverview);

async function loadAdminOverview() {
  const res = await fetch("/api/admin/overview");
  const data = await res.json();
  const s = data.summary || {};

  adminKpiGrid.innerHTML = `
    <div class="kpi-card"><div class="muted">Registered NGOs</div><div class="kpi-value">${s.total_ngos || 0}</div></div>
    <div class="kpi-card"><div class="muted">Total Applications</div><div class="kpi-value">${s.total_applications || 0}</div></div>
    <div class="kpi-card"><div class="muted">Accepted</div><div class="kpi-value">${s.accepted_count || 0}</div></div>
    <div class="kpi-card"><div class="muted">Processing</div><div class="kpi-value">${s.processing_count || 0}</div></div>
    <div class="kpi-card"><div class="muted">Flagged</div><div class="kpi-value">${s.flagged_count || 0}</div></div>
  `;

  const ngoRows = (data.ngo_stats || [])
    .map(
      (n) => `
      <tr>
        <td><strong>${n.name}</strong></td>
        <td>${n.location}</td>
        <td>${n.total_applicants}</td>
        <td>${n.accepted_volunteers}</td>
        <td>${n.present_checkins}</td>
      </tr>`
    )
    .join("");

  adminNgoTableWrap.innerHTML = `
    <table>
      <thead><tr><th>NGO</th><th>Location</th><th>Applicants</th><th>Accepted</th><th>Present Check-ins</th></tr></thead>
      <tbody>${ngoRows}</tbody>
    </table>`;

  const attDate = attendanceDateInput.value;
  const attList = data.attendance || [];
  const appRows = (data.applications || []).length
    ? (data.applications || [])
        .map((a) => {
          const rec = attList.find(
            (r) => r.ngo_id === a.ngo_id && r.student_email === a.student_email && r.date === attDate
          );
          const isPresent = rec ? Boolean(rec.present) : false;
          return `
          <tr>
            <td>${a.student_name} <span class="muted">(${a.student_email})</span></td>
            <td>${a.ngo_name}</td>
            <td>
              <select class="status-select" data-app-id="${a.id}">
                <option value="Pending" ${a.status === "Pending" ? "selected" : ""}>Pending</option>
                <option value="Accepted" ${a.status === "Accepted" ? "selected" : ""}>Accepted</option>
                <option value="Flagged" ${a.status === "Flagged" ? "selected" : ""}>Flagged</option>
              </select>
            </td>
            <td>
              <button type="button" class="btn small att-btn" data-ngo-id="${a.ngo_id}" data-email="${a.student_email}" data-present="${!isPresent}">
                ${isPresent ? "Present (Click Absent)" : "Mark Present"}
              </button>
            </td>
          </tr>`;
        })
        .join("")
    : `<tr><td colspan="4" class="muted">No volunteer applications yet.</td></tr>`;

  adminAppsTableWrap.innerHTML = `
    <table>
      <thead><tr><th>Volunteer</th><th>NGO</th><th>Status</th><th>Attendance (${attDate})</th></tr></thead>
      <tbody>${appRows}</tbody>
    </table>`;
}

adminAppsTableWrap.addEventListener("change", async (e) => {
  const sel = e.target.closest(".status-select");
  if (!sel) return;
  await fetch("/api/admin/application-status", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ application_id: Number(sel.dataset.appId), status: sel.value }),
  });
  loadAdminOverview();
});

adminAppsTableWrap.addEventListener("click", async (e) => {
  const btn = e.target.closest(".att-btn");
  if (!btn) return;
  await fetch("/api/admin/attendance", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ngo_id: Number(btn.dataset.ngoId),
      student_email: btn.dataset.email,
      date: attendanceDateInput.value,
      present: btn.dataset.present === "true",
    }),
  });
  loadAdminOverview();
});

// Initial Boot
checkSession().then(() => {
  loadTopicsCatalog();
  fetchMatches();
  loadAdminOverview();
});