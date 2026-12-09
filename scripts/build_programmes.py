"""Build data/programmes.json (the programme list in the /check form) and the
"programme_aliases" table in data/programme_clusters.json (award programme names -> these names).

Source: MOE Graduate Employment Survey 2024 on data.gov.sg (one row per degree), cleaned and
deduped, plus programmes that are newer than the survey, taken from each university's own site.
Award pages spell programmes many ways ("Bachelor of Engineering with Honours in Civil Engineering",
"Civil Engineering (4-year)"). Both matchers map those spellings onto the names below through
programme_aliases, so a student who picks "Civil Engineering" matches all of them.

Run from the repo root: python3 scripts/build_programmes.py  (prints any award name it could not map)
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
UNIS = ["NUS", "NTU", "SMU", "SUTD", "SIT", "SUSS"]

GES = "https://data.gov.sg/datasets/d_3c55210de27fcccda2ed0c63fdd2b352/view"

# name lists: (group, [programmes]). Group = faculty/school (SIT: its 5 clusters).
PROGRAMMES: dict[str, list[tuple[str, list[str]]]] = {
    "NUS": [
        ("Arts and Social Sciences", ["Arts (all majors)", "Social Sciences (all majors)"]),
        ("Business", ["Business Administration", "Business Administration (Accountancy)", "Real Estate"]),
        ("Computing", [
            "Artificial Intelligence", "Business Analytics", "Business Artificial Intelligence Systems",
            "Computer Science", "Information Security", "Information Systems",
        ]),
        ("Design and Engineering", [
            "Architecture", "Biomedical Engineering", "Chemical Engineering", "Civil Engineering",
            "Computer Engineering", "Electrical Engineering", "Engineering Science",
            "Environmental and Sustainability Engineering", "Industrial Design",
            "Industrial and Systems Engineering", "Infrastructure and Project Management",
            "Landscape Architecture", "Materials Science and Engineering", "Mechanical Engineering",
            "Robotics and Machine Intelligence",
        ]),
        ("Science", [
            "Science (all other majors)", "Computational Biology", "Data Science and Analytics",
            "Environmental Studies", "Geospatial Intelligence", "Pharmacy",
        ]),
        ("Dentistry", ["Dentistry"]),
        ("Law", ["Law"]),
        ("Medicine and Nursing", ["Medicine", "Nursing"]),
        ("Music", ["Music"]),
    ],
    "NTU": [
        ("Business", [
            "Accountancy", "Accountancy and Business", "Business",
            "Business and Computer Engineering (Double Degree)", "Business and Computing (Double Degree)",
        ]),
        ("Computing and Data Science", ["Computer Engineering", "Computer Science", "Data Science and Artificial Intelligence"]),
        ("Engineering", [
            "Aerospace Engineering", "Bioengineering", "Chemical and Biomolecular Engineering", "Civil Engineering",
            "Electrical and Electronic Engineering", "Engineering and Economics (Double Degree)",
            "Environmental Engineering", "Information Engineering and Media", "Maritime Studies",
            "Materials Engineering", "Mechanical Engineering", "Renaissance Engineering Programme",
        ]),
        ("Humanities, Arts and Social Sciences", [
            "Art, Design and Media", "Chinese", "Communication Studies", "Economics", "English", "History",
            "Interdisciplinary Double Major", "Linguistics and Multilingual Studies", "Philosophy",
            "Philosophy, Politics and Economics", "Psychology",
            "Public Policy and Global Affairs", "Sociology",
        ]),
        ("Science", [
            "Biological and Biomedical Sciences", "Biological Sciences and Psychology",
            "Biomedical Sciences and Chinese Medicine", "Chemistry and Biological Chemistry",
            "Environmental Earth Systems Science", "Mathematical Sciences", "Physics and Applied Physics",
        ]),
        ("Education (NIE)", ["Arts (with Education)", "Science (with Education)", "Sport Science and Management"]),
        ("Medicine", ["Medicine"]),
    ],
    "SMU": [
        ("Accountancy", ["Accountancy"]),
        ("Business", ["Business Management"]),
        ("Computing and Information Systems", ["Computer Science", "Computing and Law", "Information Systems", "Software Engineering"]),
        ("Economics", ["Economics"]),
        ("Law", ["Law"]),
        ("Social Sciences", ["Social Sciences"]),
        ("Integrative Studies", ["Integrative Studies"]),
    ],
    "SUTD": [
        ("Pillars", [
            "Architecture and Sustainable Design", "Computer Science and Design", "Design and Artificial Intelligence",
            "Engineering Product Development", "Engineering Systems and Design",
        ]),
    ],
    "SIT": [
        ("Engineering", [
            "Aerospace Engineering", "Aircraft Systems Engineering", "Civil Engineering", "Computer Engineering",
            "Digital Supply Chain", "Electrical and Electronic Engineering",
            "Electrical and Electronic Engineering (CSM pathway for working adults)", "Electrical Power Engineering",
            "Electronics and Data Engineering", "Infrastructure and Systems Engineering (CSM pathway for working adults)", "Marine Engineering",
            "Mechanical Design and Manufacturing Engineering", "Mechanical Engineering", "Mechatronics Systems",
            "Naval Architecture and Marine Engineering", "Offshore Engineering", "Robotics Systems",
            "Sustainable Built Environment", "Sustainable Infrastructure Engineering (Building Services)",
            "Sustainable Infrastructure Engineering (Land)", "Systems Engineering (ElectroMechanical Systems)",
        ]),
        ("Food, Chemical and Biotechnology", ["Chemical Engineering", "Food Technology", "Pharmaceutical Engineering"]),
        ("Infocomm Technology", [
            "Applied Artificial Intelligence", "Applied Artificial Intelligence and Engineering", "Applied Computing (CSM pathway for working adults)",
            "Applied Computing (Fintech)", "Business and Infocomm Technology",
            "Computer Science in Interactive Media and Game Development",
            "Computer Science in Real-Time Interactive Simulation", "Computing Science (with University of Glasgow)",
            "Information and Communications Technology (Information Security)",
            "Information and Communications Technology (Software Engineering)",
            "Integrated Studies in Technology and Management (Supply Chain)",
            "User Experience and Game Design", "User Experience and Product Management",
        ]),
        ("Health and Social Sciences", [
            "Diagnostic Radiography", "Dietetics and Nutrition", "Nursing", "Occupational Therapy", "Physiotherapy",
            "Radiation Therapy", "Speech and Language Therapy",
        ]),
        ("Business, Communication and Design", [
            "Accountancy", "Air Transport Management", "Aviation Management", "Communication and Digital Media",
            "Digital Communications and Integrated Media", "Food Business Management (Baking and Pastry Arts)",
            "Food Business Management (Culinary Arts)", "Hospitality Business", "Hospitality and Tourism Management",
        ]),
        ("Design and Media", ["Digital Art and Animation"]),  # SIT names no cluster for it
    ],
    "SUSS": [
        ("Business", ["Accountancy", "Business Analytics", "Finance", "Marketing", "Supply Chain Management"]),
        ("Human Development", ["Early Childhood Education", "Human Resource Management", "Social Work"]),
        ("Humanities and Behavioural Sciences", ["Chinese Studies"]),
        ("Law", ["Law"]),
    ],
}

# Newer than GES 2024, added from the university's own pages.
ADDED = {
    "NUS": {
        "note": "Computing and College of Design and Engineering programme pages; MOE CourseFinder (Geospatial Intelligence)",
        "urls": [
            "https://www.comp.nus.edu.sg/admissions/programmes",
            "https://cde.nus.edu.sg/undergraduate/programmes",
            "https://www.moe.gov.sg/coursefinder/coursedetail/1g-bachelor-of-science-in-geospatial-intelligence",
        ],
        "programmes": [
            "Artificial Intelligence", "Business Artificial Intelligence Systems", "Robotics and Machine Intelligence",
            "Infrastructure and Project Management", "Environmental and Sustainability Engineering", "Geospatial Intelligence",
        ],
    },
    "SMU": {"note": "named on SMU award pages", "urls": [], "programmes": ["Software Engineering", "Integrative Studies"]},
    "NTU": {"note": "named on NTU scholarship pages", "urls": [], "programmes": ["Renaissance Engineering Programme", "Philosophy, Politics and Economics"]},
    "SUSS": {"note": "named on the SUSS financial aid page", "urls": [], "programmes": ["Chinese Studies"]},
    "SIT": {
        "note": "SIT undergraduate programmes page (current intake); older names kept for students already enrolled",
        "urls": ["https://www.singaporetech.edu.sg/undergraduate-programmes",
            "https://www.singaporetech.edu.sg/undergraduate-programmes/applied-computing-fintech",
            "https://www.singaporetech.edu.sg/undergraduate-programmes/applied-computing-csm",
            "https://www.singaporetech.edu.sg/undergraduate-programmes/computing-science",
        ],
        "programmes": [
            "Applied Artificial Intelligence", "Applied Artificial Intelligence and Engineering", "Applied Computing (CSM pathway for working adults)",
            "Applied Computing (Fintech)", "Aviation Management", "Business and Infocomm Technology", "Civil Engineering",
            "Communication and Digital Media", "Digital Supply Chain", "Electrical and Electronic Engineering",
            "Hospitality and Tourism Management", "Infrastructure and Systems Engineering (CSM pathway for working adults)",
            "Electrical and Electronic Engineering (CSM pathway for working adults)",
            "Integrated Studies in Technology and Management (Supply Chain)", "Mechanical Engineering", "Nursing",
            "Robotics Systems", "Sustainable Built Environment", "User Experience and Product Management",
        ],
    },
}

# Award names that mean more than one programme, or that the normaliser can't place. Key = lower-case award name.
MANUAL: dict[str, dict[str, list[str]]] = {
    "NUS": {
        "computing": ["Artificial Intelligence", "Business Analytics", "Business Artificial Intelligence Systems",
                      "Computer Science", "Information Security", "Information Systems"],
        "engineering (excluding infrastructure and project management)": [
            "Biomedical Engineering", "Chemical Engineering", "Civil Engineering", "Computer Engineering",
            "Electrical Engineering", "Engineering Science", "Environmental and Sustainability Engineering",
            "Industrial and Systems Engineering", "Materials Science and Engineering", "Mechanical Engineering",
            "Robotics and Machine Intelligence"],
        "science (excluding environmental studies and pharmacy)": [
            "Science (all other majors)", "Computational Biology", "Data Science and Analytics", "Geospatial Intelligence"],
    },
    "SMU": {
        "business": ["Business Management"],
        "business (finance major, wealth management track)": ["Business Management"],
        "bachelor of laws": ["Law"],
    },
    "SUTD": {
        "asd": ["Architecture and Sustainable Design"],
        "csd": ["Computer Science and Design"],
        "epd": ["Engineering Product Development"],
        "esd": ["Engineering Systems and Design"],
        "healthcare engineering design track (engineering product development pillar)": ["Engineering Product Development"],
    },
    "SIT": {
        # SIT has 2 Applied Computing degrees: the full-time one with a Fintech specialisation, and the CSM
        # (Competency-based Stackable Micro-credential) pathway for working adults. EEE also has a CSM pathway.
        "bachelor of science with honours in applied computing": ["Applied Computing (Fintech)"],  # "full-time" on the page
        "bachelor of science in applied computing (via the competency-based stackable micro-credential pathway)": [
            "Applied Computing (CSM pathway for working adults)"],
        "bachelor of engineering with honours in electrical and electronic engineering (via competency-based stackable micro-credential pathway)": [
            "Electrical and Electronic Engineering (CSM pathway for working adults)"],
        "electrical and electronic engineering (competency-based stackable micro-credential pathway)": [
            "Electrical and Electronic Engineering (CSM pathway for working adults)"],
        "allied health": ["Diagnostic Radiography", "Dietetics and Nutrition", "Occupational Therapy", "Physiotherapy",
                          "Radiation Therapy", "Speech and Language Therapy"],
        "bachelor of science with honours in computing engineering": ["Computer Engineering"],
        "bachelor of business administration in food business management": [
            "Food Business Management (Baking and Pastry Arts)", "Food Business Management (Culinary Arts)"],
        "food business management": [
            "Food Business Management (Baking and Pastry Arts)", "Food Business Management (Culinary Arts)"],
        "bachelor of integrated studies (honours) in business and infocomm technology (hospitality and tourism management & artificial intelligence)": ["Business and Infocomm Technology"],
        "bachelor of integrated studies (honours) in business and infocomm technology (hospitality and tourism management and artificial intelligence)": ["Business and Infocomm Technology"],
    },
}

# Cross-university awards ("ANY" institution) name broad fields; mapped per student university.
BROAD = {
    "computing": {
        "NTU": ["Computer Engineering", "Computer Science", "Data Science and Artificial Intelligence",
                "Business and Computing (Double Degree)"],
        "SMU": ["Computer Science", "Computing and Law", "Information Systems", "Software Engineering"],
        "SUTD": ["Computer Science and Design"],
        "SIT": ["Applied Artificial Intelligence", "Applied Computing (CSM pathway for working adults)", "Applied Computing (Fintech)", "Computing Science (with University of Glasgow)",
                "Computer Science in Interactive Media and Game Development",
                "Computer Science in Real-Time Interactive Simulation",
                "Information and Communications Technology (Information Security)",
                "Information and Communications Technology (Software Engineering)"],
        "SUSS": ["Business Analytics"],
    },
    "engineering": {
        "NUS": MANUAL["NUS"]["engineering (excluding infrastructure and project management)"] + ["Infrastructure and Project Management"],
        "NTU": [p for p in PROGRAMMES["NTU"][2][1] if "Engineering" in p or p == "Bioengineering"] + ["Computer Engineering"],
        "SUTD": ["Engineering Product Development", "Engineering Systems and Design"],
        "SIT": [p for p in PROGRAMMES["SIT"][0][1] if "Engineering" in p or "Systems" in p]
        + ["Chemical Engineering", "Pharmaceutical Engineering", "Applied Artificial Intelligence and Engineering"],
    },
    "science (sit only)": {
        "SIT": ["Applied Artificial Intelligence", "Applied Computing (CSM pathway for working adults)", "Applied Computing (Fintech)", "Computing Science (with University of Glasgow)",
                "Computer Science in Interactive Media and Game Development",
                "Computer Science in Real-Time Interactive Simulation", "Diagnostic Radiography",
                "Dietetics and Nutrition", "Nursing", "Occupational Therapy", "Physiotherapy", "Radiation Therapy",
                "Speech and Language Therapy", "Air Transport Management", "Food Technology"],
    },
}
BROAD["technology"] = {u: list(BROAD["computing"].get(u, [])) for u in UNIS if u in BROAD["computing"]}
BROAD["computing"]["NUS"] = MANUAL["NUS"]["computing"]
BROAD["technology"]["NUS"] = MANUAL["NUS"]["computing"]

DEGREE = re.compile(
    r"^bachelor of (business administration|business|engineering|science|fine arts|arts|integrated studies)"
    r"\s+(in\s+)?(?=\S)"
)


def norm(name: str) -> str:
    """Lower-case programme name without degree words, honours, pathways or abbreviations."""
    s = re.sub(r"\s+", " ", name.lower().replace("&", " and ").replace("’", "'")).strip()
    s = s.replace("culinary institute of america's ", "")
    s = re.sub(r"\((honours|hons|bba|htm|asd|csd|dai|epd|esd)\)|with honours", " ", s)
    s = re.sub(r"\((via |competency|pre-registration|post-registration|4-year)[^)]*\)", " ", s)
    s = re.sub(r"\(with university of glasgow\)", " ", s)
    s = re.sub(r"\(supply chain and logistics track\)|\s-\ssecurity track$", " ", s)
    s = re.sub(r"\s+", " ", s).strip()
    s = re.sub(r"^(bsc|beng|bba|bfa)\s+", "", s)
    s = DEGREE.sub("", s) if DEGREE.match(s) else re.sub(r"^bachelor of ", "", s)
    s = re.sub(r"^in\s+", "", s)
    s = re.sub(r"\b(in|majoring)\b", " ", s)
    s = re.sub(r"[(),]", " ", s).replace("communication technology", "communications technology")
    return re.sub(r"\s+", " ", s).strip()


def main() -> int:
    awards = []
    for f in sorted(DATA.glob("*_awards.json")):
        if "browser" in f.name:
            continue
        awards += json.loads(f.read_text())
    canon = {u: [p for _, ps in PROGRAMMES[u] for p in ps] for u in UNIS}
    by_norm = {u: {norm(p): p for p in canon[u]} for u in UNIS}

    aliases: dict[str, dict[str, list[str]]] = {u: {} for u in UNIS}
    unmapped: list[str] = []
    for a in awards:
        inst = a.get("institution")
        for raw in a.get("programmes") or []:
            if raw == "ANY":
                continue
            key = raw.lower()
            targets = [inst] if inst in UNIS else UNIS
            for u in targets:
                if key in MANUAL.get(u, {}):
                    hit = MANUAL[u][key]
                elif key in BROAD:
                    hit = BROAD[key].get(u)
                else:
                    p = by_norm[u].get(norm(raw))
                    hit = [p] if p else None
                if hit is None:
                    if inst in UNIS and not key.startswith("master"):
                        unmapped.append(f"{inst}: {raw}  [{norm(raw)}]")
                    continue
                bad = [h for h in hit if h not in canon[u]]
                assert not bad, (u, raw, bad)
                if [h.lower() for h in hit] != [key]:
                    aliases[u][key] = hit

    source = {
        "about": "Programme names for the /check form, grouped by school or faculty (SIT: by cluster).",
        "source": "MOE Graduate Employment Survey 2024 (data.gov.sg), deduped: honours/non-honours and cum laude rows merged, double degrees kept.",
        "source_url": GES,
        "added_from_official_sites": ADDED,
        "checked": "2026-12-08",
        "build": "python3 scripts/build_programmes.py (also writes programme_aliases in programme_clusters.json)",
        "universities": {u: [{"group": g, "programmes": ps} for g, ps in PROGRAMMES[u]] for u in UNIS},
    }
    (DATA / "programmes.json").write_text(json.dumps(source, indent=2, ensure_ascii=False) + "\n")

    pc_path = DATA / "programme_clusters.json"
    pc = json.loads(pc_path.read_text())
    pc["programme_aliases_about"] = (
        "Award programme names (lower case) -> names in data/programmes.json, per student university. "
        "Both matchers swap an award's programme names for these before the programme check. Built by scripts/build_programmes.py."
    )
    pc["programme_aliases"] = {u: dict(sorted(aliases[u].items())) for u in UNIS if aliases[u]}
    pc_path.write_text(json.dumps(pc, indent=2, ensure_ascii=False) + "\n")

    print(f"programmes: {sum(len(v) for v in canon.values())}; aliases: {sum(len(v) for v in aliases.values())}")
    for line in sorted(set(unmapped)):
        print("UNMAPPED", line)
    return 1 if unmapped else 0


if __name__ == "__main__":
    sys.exit(main())
