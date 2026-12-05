"""Access rules, volunteer history and NGO sign-up with details. Called from app.py: install(app, globals())"""
import os
import secrets
from datetime import datetime, timezone
from flask import jsonify, request, session

RULES = {
    ("POST", "/api/apply"): "volunteer",
    ("GET", "/api/my/applications"): "volunteer",
    ("POST", "/api/ngos"): "ngo",
    ("GET", "/api/admin/overview"): "ngo",
    ("POST", "/api/admin/application-status"): "ngo",
    ("POST", "/api/admin/attendance"): "ngo",
}


def install(app, g):
    # Keep the secret key between restarts
    key_file = os.path.join(os.path.dirname(os.path.abspath(__file__)), ".secret_key")
    if not os.path.exists(key_file):
        with open(key_file, "w") as f:
            f.write(secrets.token_hex(32))
    with open(key_file) as f:
        app.secret_key = os.environ.get("FLASK_SECRET_KEY") or f.read().strip()
    app.config.update(SESSION_COOKIE_HTTPONLY=True, SESSION_COOKIE_SAMESITE="Lax")

    @app.before_request
    def enforce_roles():
        # NGO accounts must sign up through the detailed route below
        if request.method == "POST" and request.path == "/api/auth/register":
            if ((request.get_json(silent=True) or {}).get("role") or "").lower() == "ngo":
                return jsonify({"error": "NGO accounts must register with organisation details."}), 400
        needed = RULES.get((request.method, request.path))
        if not needed:
            return None
        user = session.get("user")
        if not user:
            return jsonify({"error": "Please log in or register first. Guests can only browse."}), 401
        if user.get("role") != needed:
            return jsonify({"error": f"This action is only available to {needed} accounts."}), 403
        return None

    @app.route("/api/my/applications")
    def my_applications():
        email = session["user"]["email"].lower()
        apps = g["load_json_list"](g["APPLICATIONS_FILE"])
        mine = [a for a in apps if a.get("student_email", "").lower() == email]
        mine.sort(key=lambda a: a.get("submitted_at", ""), reverse=True)
        return jsonify(mine)

    @app.route("/api/auth/register-ngo", methods=["POST"])
    def register_ngo_account():
        g["purge_expired_codes"]()
        d = request.get_json(silent=True) or {}
        s = lambda k: (d.get(k) or "").strip()
        full_name, email, password = s("full_name"), s("email").lower(), d.get("password") or ""
        name, location, phone, desc = s("name"), s("location"), s("phone"), s("description")
        contact, code, proof = s("contact").lower(), s("verification_code"), s("proof")
        sdg = (s("sdg_goal") or "SDG 17")[:30]
        interests = g["clean_tag_list"](d.get("interests"))
        availability = g["clean_tag_list"](d.get("availability"))
        skills = g["clean_tag_list"](d.get("skills"))
        try:
            hours = int(d.get("hours_per_week", 4))
        except (TypeError, ValueError):
            hours = 0

        checks = [
            (not g["is_valid_name"](full_name), "Your full name must contain letters only."),
            (not g["is_valid_email"](email), "Enter a valid login email."),
            (len(password) < 6 or len(password) > 100, "Password must be at least 6 characters."),
            (not 2 <= len(name) <= 100, "NGO name must be between 2 and 100 characters."),
            (not 2 <= len(location) <= 100, "Location must be between 2 and 100 characters."),
            (not g["is_valid_phone"](phone), "Enter a valid contact phone number."),
            (not 10 <= len(desc) <= 500, "Describe your work in 10 to 500 characters."),
            (not interests, "Add at least one work area."),
            (not availability, "Add at least one availability option."),
            (not 1 <= hours <= 40, "Hours per week must be between 1 and 40."),
            (len(proof) < 4, "Add your registration number or website as proof."),
            (not g["is_valid_email"](contact), "Enter a valid NGO contact email."),
        ]
        for bad, msg in checks:
            if bad:
                return jsonify({"error": msg}), 400

        entry = g["pending_verifications"].get(contact)
        if not entry or entry["code"] != code:
            return jsonify({"error": "Verification failed. Send a code to the NGO email and enter the exact 6 digits."}), 400

        users = g["load_json_list"](g["USERS_FILE"])
        if any(u["email"].lower() == email for u in users):
            return jsonify({"error": "An account with this email already exists. Please log in."}), 409
        all_ngos = g["get_all_ngos"]()
        if any(n["name"].strip().lower() == name.lower() for n in all_ngos):
            return jsonify({"error": "An NGO with this name already exists."}), 409

        del g["pending_verifications"][contact]
        user = {"id": len(users) + 1, "role": "ngo", "full_name": full_name, "email": email,
                "password_hash": g["hash_password"](password), "ngo_proof": proof,
                "created_at": datetime.now(timezone.utc).isoformat()}
        users.append(user)
        g["save_json_list"](g["USERS_FILE"], users)

        custom = g["load_json_list"](g["CUSTOM_NGOS_FILE"])
        custom.append({"id": max([n["id"] for n in all_ngos], default=0) + 1, "name": name,
                       "location": location, "sdg_goal": sdg, "interests": interests,
                       "availability": availability, "skills": skills, "hours_per_week": hours,
                       "description": desc, "contact": contact, "phone": phone, "verified": True})
        g["save_json_list"](g["CUSTOM_NGOS_FILE"], custom)

        safe = {"id": user["id"], "role": "ngo", "full_name": full_name, "email": email}
        session["user"] = safe
        return jsonify({"message": f"{name} is verified and listed!", "user": safe}), 201