"""
Lightweight Python port of the OpenResume extractor pipeline.

Dependencies:
  pip install pdfminer.six

Notes:
- This is a best-effort translation of the scoring + heuristics used
  in the JS project. It focuses on single-column English resumes.
- `read_pdf` uses pdfminer to extract text lines with coordinates.
- The code returns a simple `resume` dict with `profile`, `work_experiences`,
  `educations`, `projects`, and `skills` keys.

Usage:
  from parse_resume import parse_resume_from_pdf
  resume = parse_resume_from_pdf("/path/to/resume.pdf")

"""
from dataclasses import dataclass
from typing import List, Dict, Any, Optional, Tuple
import re

# PDF parsing
from pdfminer.high_level import extract_pages
from pdfminer.layout import LTTextLineHorizontal


@dataclass
class TextItem:
    text: str
    x: float
    y: float
    width: float
    page: int


@dataclass
class Line:
    text: str
    x: float
    y: float
    page: int


def read_pdf(path: str) -> List[TextItem]:
    """Extract text lines from PDF with approximate coordinates using pdfminer."""
    items: List[TextItem] = []
    for page_no, page_layout in enumerate(extract_pages(path), start=1):
        for element in page_layout:
            if isinstance(element, LTTextLineHorizontal):
                text = element.get_text().strip()
                if not text:
                    continue
                x0, y0, x1, y1 = element.bbox
                items.append(TextItem(text=text, x=x0, y=y0, width=x1 - x0, page=page_no))
    # Sort by page then y desc then x ascending
    items.sort(key=lambda it: (it.page, -it.y, it.x))
    return items


def group_text_items_into_lines(items: List[TextItem]) -> List[Line]:
    """In this simplified pipeline, each TextItem is already a line from pdfminer.
    Return Line objects preserving order.
    """
    return [Line(text=i.text, x=i.x, y=i.y, page=i.page) for i in items]


SECTION_KEYWORDS = [
    "experience",
    "work",
    "education",
    "skills",
    "projects",
    "summary",
    "profile",
    "contact",
]


def looks_like_section_title(s: str) -> bool:
    t = s.strip().lower()
    if not t:
        return False
    # common keyword exactly
    for k in SECTION_KEYWORDS:
        if k == t or t.startswith(k + " "):
            return True
    # all-caps short title
    if len(s) < 40 and s.upper() == s and re.search(r"[A-Z]", s):
        return True
    return False


def group_lines_into_sections(lines: List[Line]) -> Dict[str, List[Line]]:
    """Group contiguous lines into named sections using headings heuristics.
    Returns dict: section_name -> list[Line]. The profile section is 'profile' (top block).
    """
    sections: Dict[str, List[Line]] = {}
    current_section = "profile"
    sections[current_section] = []

    for line in lines:
        if looks_like_section_title(line.text):
            # normalize section key
            key = line.text.strip().lower()
            # pick a canonical name from keywords if present
            for k in SECTION_KEYWORDS:
                if k in key:
                    current_section = k
                    break
            else:
                # fallback: use normalized title
                current_section = re.sub(r"[^a-z0-9]+", "-", key)
            sections.setdefault(current_section, [])
            continue
        sections.setdefault(current_section, []).append(line)

    return sections


# --- helpers for scoring / features ---
EMAIL_RE = re.compile(r"[\w.%-]+@[\w.-]+\.[A-Za-z]{2,}")
PHONE_RE = re.compile(r"(?:\+?\d{1,3}[-.\s]?)?(?:\(\d{3}\)|\d{3})[-.\s]?\d{3}[-.\s]?\d{4}")
URL_RE = re.compile(r"https?://\S+|www\.\S+", re.IGNORECASE)
STREET_RE = re.compile(r"\b\d{1,6}\s+[A-Za-z0-9.#'/-]+\s+(Street|St|Avenue|Ave|Road|Rd|Boulevard|Blvd|Lane|Ln|Drive|Dr|Court|Ct|Way|Parkway|Pkwy|Place|Pl)\b", re.IGNORECASE)


def split_delimited(text: str) -> List[str]:
    """Split text by common inline delimiters and return trimmed candidates."""
    parts = re.split(r"\s*[|/—-]\s*", text)
    # also split comma lists if long
    if len(parts) == 1 and "," in text and len(text) > 40:
        parts = [p.strip() for p in text.split(",") if p.strip()]
    return [p.strip() for p in parts if p.strip()]


def score_candidate(candidate: str) -> Dict[str, float]:
    """Return feature scores for the candidate as a dict of named scores."""
    s = {}
    s["email"] = 10.0 if EMAIL_RE.search(candidate) else 0.0
    s["phone"] = 8.0 if PHONE_RE.search(candidate) else 0.0
    s["url"] = 6.0 if URL_RE.search(candidate) else 0.0
    s["street"] = 6.0 if STREET_RE.search(candidate) else 0.0
    # name-ish heuristic: contains two capitalized words and letters only
    name_like = bool(re.match(r"^[A-Z][a-zA-Z'-]+\s+[A-Z][a-zA-Z'-]+(\s+[A-Z][a-zA-Z'-]+)?$", candidate))
    s["name"] = 5.0 if name_like else 0.0
    # long text favors summary
    s["summary"] = max(0.0, min(5.0, (len(candidate) - 50) / 30.0))
    s["total"] = sum(s.values())
    return s


def choose_best(candidates: List[str], key: str) -> Optional[str]:
    """Choose best candidate for the desired key using feature heuristics."""
    best = None
    best_score = -1.0
    for c in candidates:
        sc = score_candidate(c)
        # map key -> which feature weight to prioritize
        weight_lookup = {
            "email": sc["email"],
            "phone": sc["phone"],
            "url": sc["url"],
            "address": sc["street"],
            "name": sc["name"],
            "summary": sc["summary"],
        }
        score = weight_lookup.get(key, sc["total"]) + sc.get("total", 0)
        # small tie-breakers
        if score > best_score:
            best_score = score
            best = c
    return best


# --- extractors ---

def extract_profile(section_lines: List[Line]) -> Dict[str, Any]:
    text_lines = [ln.text for ln in section_lines if ln.text.strip()]
    candidates: List[str] = []
    for ln in text_lines:
        candidates.extend(split_delimited(ln))

    # remove obvious phone/email/url candidates from name pool when selecting name
    name_candidate = None
    if candidates:
        # try pick name as the first candidate that looks like a person
        for c in candidates:
            if EMAIL_RE.search(c) or URL_RE.search(c) or PHONE_RE.search(c):
                continue
            if re.search(r"[A-Za-z]", c) and len(c.split()) <= 4:
                name_candidate = c
                break

    email = choose_best(candidates, "email") or ""
    phone = choose_best(candidates, "phone") or ""
    url = choose_best(candidates, "url") or ""
    address = choose_best(candidates, "address") or ""
    summary = None
    # treat the longest block as summary if long
    if text_lines:
        longest = max(text_lines, key=lambda s: len(s))
        if len(longest) > 80:
            summary = longest

    name = name_candidate or (text_lines[0] if text_lines else "")

    # split name into first/last heuristically
    first_name = ""
    last_name = ""
    if name:
        parts = name.split()
        if len(parts) == 1:
            first_name = parts[0]
        else:
            first_name = parts[0]
            last_name = " ".join(parts[1:])

    return {
        "name": name,
        "firstName": first_name,
        "lastName": last_name,
        "address": address,
        "email": email,
        "phone": phone,
        "url": url,
        "summary": summary or "",
    }


def divide_subsections(lines: List[Line]) -> List[List[Line]]:
    """Simple subsection splitter: blank-line separators or large y jumps.
    Here we just split on lines that look like headers (all-caps) or empty lines.
    """
    subs: List[List[Line]] = []
    current: List[Line] = []
    prev_y = None
    for ln in lines:
        txt = ln.text.strip()
        if not txt:
            if current:
                subs.append(current)
                current = []
            prev_y = ln.y
            continue
        if txt.upper() == txt and len(txt) < 60 and " " in txt:
            # header-like line -> new subsection
            if current:
                subs.append(current)
            current = [ln]
            prev_y = ln.y
            continue
        current.append(ln)
        prev_y = ln.y
    if current:
        subs.append(current)
    return subs


def parse_work_subsection(lines: List[Line]) -> Dict[str, Any]:
    # heuristics: first line may contain company / title / date with delimiters
    texts = [l.text for l in lines if l.text.strip()]
    header = texts[0] if texts else ""
    parts = split_delimited(header)
    company = ""
    title = ""
    date = ""
    location = ""
    if len(parts) >= 1:
        company = parts[0]
    if len(parts) >= 2:
        # guess if part 2 is date
        if re.search(r"\d{4}", parts[1]):
            date = parts[1]
        else:
            title = parts[1]
    if len(parts) >= 3:
        location = parts[2]
    descriptions = texts[1:]
    return {"company": company, "jobTitle": title, "date": date, "location": location, "descriptions": descriptions}


def extract_work_experience(section_lines: List[Line]) -> List[Dict[str, Any]]:
    subsections = divide_subsections(section_lines)
    experiences = [parse_work_subsection(sub) for sub in subsections if sub]
    return experiences


def extract_education(section_lines: List[Line]) -> List[Dict[str, Any]]:
    subsections = divide_subsections(section_lines)
    edus = []
    for sub in subsections:
        texts = [l.text for l in sub if l.text.strip()]
        # heuristics: first line may be school + degree
        header = texts[0] if texts else ""
        parts = split_delimited(header)
        school = parts[0] if parts else ""
        degree = parts[1] if len(parts) > 1 else ""
        date = ""
        for p in parts[1:]:
            if re.search(r"\d{4}", p):
                date = p
                break
        descriptions = texts[1:]
        edus.append({"school": school, "degree": degree, "date": date, "descriptions": descriptions})
    return edus


def extract_skills(section_lines: List[Line]) -> Dict[str, Any]:
    texts = [l.text for l in section_lines if l.text.strip()]
    if not texts:
        return {"descriptions": [], "featuredSkills": []}
    # join and split by common separators
    joined = " ".join(texts)
    skills = re.split(r"[,;•\n\\|]", joined)
    skills = [s.strip() for s in skills if s.strip()]
    featured = [ {"skill": s, "rating": 4} for s in skills[:6] ]
    return {"descriptions": skills, "featuredSkills": featured}


def extract_resume_from_sections(sections: Dict[str, List[Line]]) -> Dict[str, Any]:
    resume: Dict[str, Any] = {
        "profile": {},
        "workExperiences": [],
        "educations": [],
        "projects": [],
        "skills": {"descriptions": [], "featuredSkills": []},
        "custom": {"descriptions": []},
    }

    # Profile: top-of-document (key 'profile')
    profile_lines = sections.get("profile", [])
    resume["profile"] = extract_profile(profile_lines)

    # Work
    for k in sections:
        if k in ("work", "experience"):
            resume["workExperiences"] = extract_work_experience(sections[k])
            break
    # Education
    for k in sections:
        if k in ("education", "educations"):
            resume["educations"] = extract_education(sections[k])
            break
    # Skills
    for k in sections:
        if k == "skills":
            resume["skills"] = extract_skills(sections[k])
            break

    return resume


# Top-level function matching JS API
def parse_resume_from_pdf(path: str) -> Dict[str, Any]:
    items = read_pdf(path)
    lines = group_text_items_into_lines(items)
    sections = group_lines_into_sections(lines)
    resume = extract_resume_from_sections(sections)
    return resume


if __name__ == "__main__":
    import sys
    if len(sys.argv) < 2:
        print("Usage: python parse_resume.py <file.pdf>")
        sys.exit(2)
    r = parse_resume_from_pdf(sys.argv[1])
    import json
    print(json.dumps(r, indent=2))
