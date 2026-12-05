import hashlib
import json
import os
import random
import re
import secrets
import time
from datetime import datetime, timezone
from flask import Flask, jsonify, render_template, request, session

app = Flask(__name__)
app.secret_key = os.environ.get("FLASK_SECRET_KEY", secrets.token_hex(16))

USERS_FILE = "users.json"
CUSTOM_NGOS_FILE = "ngos.json"
APPLICATIONS_FILE = "applications.json"
ATTENDANCE_FILE = "attendance.json"
VERIFICATION_TTL_SECONDS = 600

NAME_PATTERN = re.compile(r"^[A-Za-zÀ-ÖØ-öø-ÿ]+(?:[ '\-][A-Za-zÀ-ÖØ-öø-ÿ]+)*$")
EMAIL_PATTERN = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
PHONE_PATTERN = re.compile(r"^[0-9+\-\s()]{7,20}$")
DATE_PATTERN = re.compile(r"^\d{4}-\d{2}-\d{2}$")

TOPICS_CATALOG = [
    {"slug": "teaching", "label": "Teaching"},
    {"slug": "tree-planting", "label": "Tree Planting"},
    {"slug": "animal-care", "label": "Animal Care"},
    {"slug": "environment", "label": "Environment"},
    {"slug": "mentoring", "label": "Mentoring"},
    {"slug": "music", "label": "Music"},
]

PRESET_NGOS = [
    {
        "id": 1,
        "name": "Green Roots Initiative",
        "location": "Peenya & North Bengaluru",
        "sdg_goal": "SDG 13 & 15",
        "interests": ["tree-planting", "environment"],
        "availability": ["weekends", "mornings", "saturday", "sunday"],
        "skills": ["teamwork", "physical-work", "photography"],
        "hours_per_week": 4,
        "description": "Weekend sapling drives, urban greening, and park restoration with local schools and community parks.",
        "contact": "hello@greenroots.org",
        "phone": "+91 98450 11223",
        "verified": True,
    },
    {
        "id": 2,
        "name": "Bright Futures Learning Hub",
        "location": "Yeshwanthpur",
        "sdg_goal": "SDG 4",
        "interests": ["teaching", "mentoring"],
        "availability": ["weekdays-evening", "weekends", "thursday", "friday"],
        "skills": ["teaching", "patience", "communication"],
        "hours_per_week": 5,
        "description": "After-school math, English, and digital literacy tutoring for underprivileged students with structured lesson guides.",
        "contact": "volunteer@brightfutures.org",
        "phone": "+91 98450 22334",
        "verified": True,
    },
    {
        "id": 3,
        "name": "Paws & Claws Sanctuary",
        "location": "Malleshwaram",
        "sdg_goal": "SDG 15",
        "interests": ["animal-care"],
        "availability": ["weekends", "mornings", "thursday", "sunday"],
        "skills": ["animal-care", "first-aid", "photography"],
        "hours_per_week": 4,
        "description": "Feeding, shelter upkeep, basic care support, and adoption awareness campaigns for rescued street animals.",
        "contact": "care@pawsclaws.org",
        "phone": "+91 98450 33445",
        "verified": True,
    },
    {
        "id": 4,
        "name": "Code & Care Youth Collective",
        "location": "Remote",
        "sdg_goal": "SDG 4 & 10",
        "interests": ["teaching", "mentoring"],
        "availability": ["weekdays-evening", "remote", "friday"],
        "skills": ["coding", "presentation", "mentoring"],
        "hours_per_week": 3,
        "description": "Online coding mentorship, basic computer literacy, and digital safety sessions for students from anywhere.",
        "contact": "team@codeandcare.org",
        "phone": "+91 98450 44556",
        "verified": True,
    },
    {
        "id": 5,
        "name": "Kindred Critters Rescue",
        "location": "Hebbal",
        "sdg_goal": "SDG 15",
        "interests": ["animal-care", "environment"],
        "availability": ["weekends", "remote", "saturday"],
        "skills": ["photography", "outreach", "first-aid"],
        "hours_per_week": 6,
        "description": "Wildlife care support, lake and habitat cleanups, and community adoption outreach drives.",
        "contact": "info@kindredcritters.org",
        "phone": "+91 98450 55667",
        "verified": True,
    },
]

pending_verifications = {}


def hash_password(password: str, salt: str = None) -> str:
    if salt is None:
        salt = secrets.token_hex(8)
    digest = hashlib.sha256(f"{salt}:{password}".encode("utf-8")).hexdigest()
    return f"{salt}${digest}"


def verify_password(password: str, stored_hash: str) -> bool:
    if "$" not in stored_hash:
        return False
    salt, expected = stored_hash.split("$", 1)
    actual = hashlib.sha256(f"{salt}:{password}".encode("utf-8")).hexdigest()
    return secrets.compare_digest(actual, expected)


def is_valid_name(name: str) -> bool:
    cleaned = name.strip()
    if len(cleaned) < 2 or len(cleaned) > 80:
        return False
    return bool(NAME_PATTERN.match(cleaned))


def is_valid_email(email: str) -> bool:
    cleaned = email.strip()
    if len(cleaned) < 5 or len(cleaned) > 120:
        return False
    return bool(EMAIL_PATTERN.match(cleaned))


def is_valid_phone(phone: str) -> bool:
    cleaned = phone.strip()
    return bool(PHONE_PATTERN.match(cleaned)) and sum(ch.isdigit() for ch in cleaned) >= 7


def clean_tag_list(raw_list, max_items=15, max_len=40):
    if not isinstance(raw_list, list):
        return []
    cleaned = []
    seen = set()
    for item in raw_list:
        if not isinstance(item, str):
            continue
        val = item.strip().lower()
        if not val or len(val) > max_len:
            continue
        if val not in seen:
            seen.add(val)
            cleaned.append(val)
        if len(cleaned) >= max_items:
            break
    return cleaned


def load_json_list(filepath):
    if not os.path.exists(filepath):
        return []
    with open(filepath, "r", encoding="utf-8") as f:
        data = json.load(f)
        return data if isinstance(data, list) else []


def save_json_list(filepath, records):
    with open(filepath, "w", encoding="utf-8") as f:
        json.dump(records, f, indent=2)


def get_all_ngos():
    return PRESET_NGOS + load_json_list(CUSTOM_NGOS_FILE)


def purge_expired_codes():
    now = time.time()
    expired = [k for k, v in pending_verifications.items() if v["expires_at"] < now]
    for k in expired:
        del pending_verifications[k]


def tag_matches(selected_list, candidate_list):
    matched = []
    for cand in candidate_list:
        c_low = cand.lower()
        if any(sel in c_low or c_low in sel for sel in selected_list):
            matched.append(cand)
    return matched


@app.route("/")
def home():
    return render_template("index.html")


@app.route("/api/session", methods=["GET"])
def get_session():
    user = session.get("user")
    return jsonify({"authenticated": bool(user), "user": user})


@app.route("/api/auth/register", methods=["POST"])
def auth_register():
    data = request.get_json(silent=True) or {}
    role = (data.get("role") or "").strip().lower()
    full_name = (data.get("full_name") or "").strip()
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""

    if role not in ("volunteer", "ngo"):
        return jsonify({"error": "Role must be either volunteer or ngo."}), 400
    if not is_valid_name(full_name):
        return jsonify({"error": "Full name must contain letters only (no numbers or symbols)."}), 400
    if not is_valid_email(email):
        return jsonify({"error": "Please enter a valid email address."}), 400
    if len(password) < 6 or len(password) > 100:
        return jsonify({"error": "Password must be at least 6 characters."}), 400

    users = load_json_list(USERS_FILE)
    if any(u["email"].lower() == email for u in users):
        return jsonify({"error": "An account with this email already exists. Please log in."}), 409

    user_record = {
        "id": len(users) + 1,
        "role": role,
        "full_name": full_name,
        "email": email,
        "password_hash": hash_password(password),
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    users.append(user_record)
    save_json_list(USERS_FILE, users)

    safe_user = {"id": user_record["id"], "role": role, "full_name": full_name, "email": email}
    session["user"] = safe_user
    return jsonify({"message": f"Registered as {role}!", "user": safe_user}), 201


@app.route("/api/auth/login", methods=["POST"])
def auth_login():
    data = request.get_json(silent=True) or {}
    role = (data.get("role") or "").strip().lower()
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""

    if role not in ("volunteer", "ngo"):
        return jsonify({"error": "Please select volunteer or ngo."}), 400
    if not is_valid_email(email) or not password:
        return jsonify({"error": "Email and password are required."}), 400

    users = load_json_list(USERS_FILE)
    user = next((u for u in users if u["email"].lower() == email), None)
    if not user or not verify_password(password, user["password_hash"]):
        return jsonify({"error": "Invalid email or password."}), 401
    if user["role"] != role:
        return jsonify({"error": f"This account is registered as {user['role']}, not {role}."}), 403

    safe_user = {"id": user["id"], "role": user["role"], "full_name": user["full_name"], "email": user["email"]}
    session["user"] = safe_user
    return jsonify({"message": f"Welcome back, {user['full_name']}!", "user": safe_user})


@app.route("/api/auth/logout", methods=["POST"])
def auth_logout():
    session.pop("user", None)
    return jsonify({"message": "Logged out."})


@app.route("/api/catalog", methods=["GET"])
def get_catalog():
    all_ngos = get_all_ngos()
    topics = []
    for t in TOPICS_CATALOG:
        matching_ngos = [n for n in all_ngos if t["slug"] in [x.lower() for x in n["interests"]]]
        topics.append({
            "slug": t["slug"],
            "label": t["label"],
            "count": len(matching_ngos),
            "ngos": matching_ngos,
        })
    return jsonify({"topics": topics, "ngos": all_ngos})


@app.route("/api/ngos", methods=["GET"])
def get_ngos():
    return jsonify(get_all_ngos())


@app.route("/api/ngos/send-code", methods=["POST"])
def send_ngo_verification_code():
    purge_expired_codes()
    data = request.get_json(silent=True) or {}
    email = (data.get("email") or "").strip().lower()

    if not is_valid_email(email):
        return jsonify({"error": "Enter a valid NGO email before requesting a code."}), 400

    code = f"{random.randint(100000, 999999)}"
    pending_verifications[email] = {
        "code": code,
        "expires_at": time.time() + VERIFICATION_TTL_SECONDS,
    }
    return jsonify({
        "message": "6-digit verification code generated.",
        "demo_code": code,
        "expires_in_minutes": 10,
    })


@app.route("/api/ngos", methods=["POST"])
def register_ngo():
    purge_expired_codes()
    data = request.get_json(silent=True) or {}

    name = (data.get("name") or "").strip()
    location = (data.get("location") or "").strip()
    sdg_goal = (data.get("sdg_goal") or "SDG 17").strip()
    phone = (data.get("phone") or "").strip()
    description = (data.get("description") or "").strip()
    contact = (data.get("contact") or "").strip().lower()
    verification_code = (data.get("verification_code") or "").strip()
    interests = clean_tag_list(data.get("interests"))
    availability = clean_tag_list(data.get("availability"))
    skills = clean_tag_list(data.get("skills"))

    try:
        hours_per_week = int(data.get("hours_per_week", 4))
    except (TypeError, ValueError):
        return jsonify({"error": "Hours per week must be a valid number."}), 400

    if len(name) < 2 or len(name) > 100:
        return jsonify({"error": "NGO name must be between 2 and 100 characters."}), 400
    if len(location) < 2 or len(location) > 100:
        return jsonify({"error": "Location must be between 2 and 100 characters."}), 400
    if not is_valid_phone(phone):
        return jsonify({"error": "Enter a valid contact phone number (at least 7 digits)."}), 400
    if len(description) < 10 or len(description) > 500:
        return jsonify({"error": "Description must be between 10 and 500 characters."}), 400
    if not is_valid_email(contact):
        return jsonify({"error": "Enter a valid NGO contact email."}), 400
    if not interests:
        return jsonify({"error": "Select or add at least one interest."}), 400
    if not availability:
        return jsonify({"error": "Select or add at least one availability option."}), 400
    if hours_per_week < 1 or hours_per_week > 40:
        return jsonify({"error": "Hours per week must be between 1 and 40."}), 400

    auth_entry = pending_verifications.get(contact)
    if not auth_entry or auth_entry["code"] != verification_code:
        return jsonify({"error": "Verification failed. Request a code and enter the exact 6 digits."}), 400

    all_ngos = get_all_ngos()
    if any(n["name"].strip().lower() == name.lower() for n in all_ngos):
        return jsonify({"error": "An NGO with this name already exists."}), 409

    del pending_verifications[contact]
    custom_ngos = load_json_list(CUSTOM_NGOS_FILE)
    next_id = max([n["id"] for n in all_ngos], default=0) + 1

    new_ngo = {
        "id": next_id,
        "name": name,
        "location": location,
        "sdg_goal": sdg_goal[:30] or "SDG 17",
        "interests": interests,
        "availability": availability,
        "skills": skills,
        "hours_per_week": hours_per_week,
        "description": description,
        "contact": contact,
        "phone": phone,
        "verified": True,
    }
    custom_ngos.append(new_ngo)
    save_json_list(CUSTOM_NGOS_FILE, custom_ngos)

    return jsonify({"message": f"{name} is verified and listed!", "ngo": new_ngo}), 201


@app.route("/api/match", methods=["POST"])
def match_ngos():
    data = request.get_json(silent=True) or {}
    selected_interests = clean_tag_list(data.get("interests"))
    selected_availability = clean_tag_list(data.get("availability"))
    selected_skills = clean_tag_list(data.get("skills"))
    location_query = (data.get("location") or "").strip().lower()
    one_day_date = (data.get("one_day_date") or "").strip()

    try:
        max_hours = int(data.get("max_hours", 20))
    except (TypeError, ValueError):
        max_hours = 20

    day_name = ""
    if one_day_date and DATE_PATTERN.match(one_day_date):
        try:
            dt = datetime.strptime(one_day_date, "%Y-%m-%d")
            day_name = dt.strftime("%A").lower()
        except ValueError:
            day_name = ""

    all_ngos = get_all_ngos()
    total_criteria = (
        len(selected_interests)
        + len(selected_availability)
        + len(selected_skills)
        + (1 if location_query else 0)
        + (1 if day_name else 0)
    )

    results = []
    for ngo in all_ngos:
        if ngo.get("hours_per_week", 4) > max_hours:
            continue

        loc_match = bool(location_query and location_query in ngo["location"].lower())
        if location_query and not loc_match and total_criteria == 1:
            continue

        matched_interests = tag_matches(selected_interests, ngo.get("interests", []))
        avail_pool = list(ngo.get("availability", []))
        if day_name and day_name not in avail_pool:
            if day_name in ("saturday", "sunday") and "weekends" in avail_pool:
                avail_pool.append(day_name)
            elif day_name in ("monday", "tuesday", "wednesday", "thursday", "friday") and "weekdays-evening" in avail_pool:
                avail_pool.append(day_name)

        avail_query_list = list(selected_availability)
        if day_name and day_name not in avail_query_list:
            avail_query_list.append(day_name)

        matched_availability = tag_matches(avail_query_list, avail_pool)
        matched_skills = tag_matches(selected_skills, ngo.get("skills", []))

        matched_points = (
            len(matched_interests)
            + len(matched_availability)
            + len(matched_skills)
            + (1 if loc_match else 0)
        )

        if total_criteria == 0:
            score = 0
        else:
            denom = max(total_criteria, 1)
            score = min(100, round((matched_points / denom) * 100))

        results.append({
            **ngo,
            "match_score": score,
            "matched_interests": matched_interests,
            "matched_availability": matched_availability,
            "matched_skills": matched_skills,
            "location_matched": loc_match,
        })

    if total_criteria > 0:
        results = [r for r in results if r["match_score"] > 0]
        results.sort(key=lambda r: r["match_score"], reverse=True)

    return jsonify({
        "matches": results,
        "total_criteria": total_criteria,
        "selected_day": day_name,
    })


@app.route("/api/apply", methods=["POST"])
def apply_volunteer():
    data = request.get_json(silent=True) or {}
    session_user = session.get("user")

    student_name = (data.get("student_name") or (session_user["full_name"] if session_user else "") or "").strip()
    student_email = (data.get("student_email") or (session_user["email"] if session_user else "") or "").strip().lower()
    ngo_id = data.get("ngo_id")
    interests = clean_tag_list(data.get("interests"))
    skills = clean_tag_list(data.get("skills"))
    event_date = (data.get("event_date") or "").strip()

    if not student_name or not student_email or ngo_id is None:
        return jsonify({"error": "Full name, email, and NGO selection are required."}), 400
    if not is_valid_name(student_name):
        return jsonify({"error": "Full name must contain letters only (no numbers or symbols)."}), 400
    if not is_valid_email(student_email):
        return jsonify({"error": "Please enter a valid email address."}), 400
    if isinstance(ngo_id, bool) or not isinstance(ngo_id, int):
        return jsonify({"error": "Invalid NGO selection."}), 400

    ngo = next((n for n in get_all_ngos() if n["id"] == ngo_id), None)
    if not ngo:
        return jsonify({"error": "Selected NGO was not found."}), 404

    existing_apps = load_json_list(APPLICATIONS_FILE)
    duplicate = any(
        a.get("student_email", "").lower() == student_email and a.get("ngo_id") == ngo_id
        for a in existing_apps
    )
    if duplicate:
        return jsonify({"error": f"You have already applied to {ngo['name']} with this email."}), 409

    record = {
        "id": len(existing_apps) + 1,
        "student_name": student_name,
        "student_email": student_email,
        "ngo_id": ngo_id,
        "ngo_name": ngo["name"],
        "interests": interests,
        "skills": skills,
        "event_date": event_date,
        "status": "Pending",
        "submitted_at": datetime.now(timezone.utc).isoformat(),
    }
    existing_apps.append(record)
    save_json_list(APPLICATIONS_FILE, existing_apps)

    return jsonify({"message": f"Interest submitted to {ngo['name']}!", "application": record}), 201


@app.route("/api/admin/overview", methods=["GET"])
def admin_overview():
    all_ngos = get_all_ngos()
    apps = load_json_list(APPLICATIONS_FILE)
    attendance = load_json_list(ATTENDANCE_FILE)

    ngo_stats = []
    for ngo in all_ngos:
        ngo_apps = [a for a in apps if a["ngo_id"] == ngo["id"]]
        accepted_apps = [a for a in ngo_apps if a.get("status") == "Accepted"]
        present_count = sum(1 for rec in attendance if rec.get("ngo_id") == ngo["id"] and rec.get("present"))
        ngo_stats.append({
            "id": ngo["id"],
            "name": ngo["name"],
            "location": ngo["location"],
            "total_applicants": len(ngo_apps),
            "accepted_volunteers": len(accepted_apps),
            "present_checkins": present_count,
        })

    summary = {
        "total_ngos": len(all_ngos),
        "total_applications": len(apps),
        "accepted_count": sum(1 for a in apps if a.get("status") == "Accepted"),
        "processing_count": sum(1 for a in apps if a.get("status", "Pending") == "Pending"),
        "flagged_count": sum(1 for a in apps if a.get("status") == "Flagged"),
        "attendance_records": len(attendance),
    }
    return jsonify({
        "summary": summary,
        "ngo_stats": ngo_stats,
        "applications": apps,
        "attendance": attendance,
    })


@app.route("/api/admin/application-status", methods=["POST"])
def update_application_status():
    data = request.get_json(silent=True) or {}
    app_id = data.get("application_id")
    status = (data.get("status") or "").strip()

    if status not in ("Pending", "Accepted", "Flagged"):
        return jsonify({"error": "Invalid status value."}), 400

    apps = load_json_list(APPLICATIONS_FILE)
    target = next((a for a in apps if a["id"] == app_id), None)
    if not target:
        return jsonify({"error": "Application not found."}), 404

    target["status"] = status
    save_json_list(APPLICATIONS_FILE, apps)
    return jsonify({"message": f"Application marked as {status}.", "application": target})


@app.route("/api/admin/attendance", methods=["POST"])
def mark_attendance():
    data = request.get_json(silent=True) or {}
    ngo_id = data.get("ngo_id")
    student_email = (data.get("student_email") or "").strip().lower()
    date_str = (data.get("date") or datetime.now(timezone.utc).strftime("%Y-%m-%d")).strip()
    present = bool(data.get("present", True))

    if not isinstance(ngo_id, int) or not is_valid_email(student_email):
        return jsonify({"error": "Valid NGO and volunteer email are required."}), 400
    if not DATE_PATTERN.match(date_str):
        return jsonify({"error": "Date must be in YYYY-MM-DD format."}), 400

    ngo = next((n for n in get_all_ngos() if n["id"] == ngo_id), None)
    if not ngo:
        return jsonify({"error": "NGO not found."}), 404

    attendance = load_json_list(ATTENDANCE_FILE)
    existing = next(
        (r for r in attendance if r["ngo_id"] == ngo_id and r["student_email"].lower() == student_email and r["date"] == date_str),
        None,
    )
    if existing:
        existing["present"] = present
        existing["updated_at"] = datetime.now(timezone.utc).isoformat()
    else:
        attendance.append({
            "id": len(attendance) + 1,
            "ngo_id": ngo_id,
            "ngo_name": ngo["name"],
            "student_email": student_email,
            "date": date_str,
            "present": present,
            "updated_at": datetime.now(timezone.utc).isoformat(),
        })

    save_json_list(ATTENDANCE_FILE, attendance)
    return jsonify({"message": f"Attendance saved ({'Present' if present else 'Absent'}) for {date_str}."})

from guards import install
install(app,globals())

if __name__ == "__main__":
    app.run(debug=True, port=5000)
