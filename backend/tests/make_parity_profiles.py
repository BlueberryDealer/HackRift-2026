"""Writes backend/tests/fixtures/parity_profiles.json: a fixed grid of student profiles used to
check that the Python evaluator and frontend/lib/mockMatch.ts agree award by award.
Regenerate the expected outputs with:  cd frontend && PARITY=1 npx vitest run lib/parity.dump.test.ts
"""
import itertools, json, random
from pathlib import Path

random.seed(7)
OUT = Path(__file__).parent / "fixtures" / "parity_profiles.json"
opts = json.loads((Path(__file__).parent / "fixtures" / "programme_options.json").read_text())  # award spellings
# The form's names (data/programmes.json), so the programme_aliases path is covered too.
form = json.loads((Path(__file__).resolve().parents[2] / "data" / "programmes.json").read_text())["universities"]
for u, groups in form.items():
    opts[u] = [x for g in groups for x in g["programmes"]] + opts.get(u, [])
unis = ["NUS", "NTU", "SMU", "SUTD", "SIT", "SUSS", None]
cits = ["Singapore Citizen", "Singapore Permanent Resident", "International Student", None]
nats = [None, "Malaysia", "Vietnam", "China", "India", "Outside Asia"]
housing = [None, "HDB 1-2 room", "HDB 3 room", "HDB 4 room", "HDB 5 room / Executive", "Private property"]
clusters = [None, "Infocomm Technology", "Engineering", "ICT", "Health & Social Sciences"]
profiles = []
for i in range(120):
    u = random.choice(unis)
    progs = opts.get(u or "", [])
    c = random.choice(cits)
    profiles.append({
        "university": u,
        "programme": random.choice(progs + [None]) if progs else None,
        "study_year": random.choice([None, 1, 2, 3, 4]),
        "citizenship": c,
        "nationality": random.choice(nats) if c == "International Student" else None,
        "enrolment_status": random.choice(["full-time", "full-time", "part-time", None]),
        "monthly_household_income_sgd": random.choice([None, 0, 1800, 2600, 3600, 4000, 6300, 9000, 15000]),
        "household_size": random.choice([None, 1, 2, 3, 4, 5, 6]),
        "first_degree": random.choice([None, True, True, False]),
        "housing_type": random.choice(housing),
        "race": random.choice([None, "Chinese", "Malay", "Indian", "Eurasian", "Other"]),
        "gender": random.choice([None, "female", "male"]),
        "course_cluster": random.choice(clusters),
        "gpa": random.choice([None, 2.5, 3.0, 3.4, 3.6, 3.9, 4.5]),
    })
OUT.write_text(json.dumps(profiles, indent=1))
print(len(profiles), "profiles ->", OUT)
