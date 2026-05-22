Python port of the OpenResume extractor pipeline

Requirements

- Python 3.8+
- pdfminer.six

Install

```bash
pip install pdfminer.six
```

Usage

```python
from parse_resume import parse_resume_from_pdf

resume = parse_resume_from_pdf("/path/to/resume.pdf")
print(resume)
```

Notes

- This is a heuristic port of the JS feature-scoring extractor. It focuses on single-column English resumes.
- It returns a dictionary similar in shape to the original project's `Resume` object with keys: `profile`, `workExperiences`, `educations`, `projects`, `skills`.
- For production use, add more robust coordinate parsing, tests, and NER integration.
