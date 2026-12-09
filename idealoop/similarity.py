"""Stage 1 of duplicate detection: cheap similarity search, no LLM.

TF-IDF cosine over normalised words: light stemming plus a small synonym map, so
"reserve staging servers" and "booking tool to lock test environments" still meet.
Runs with no extra services. To use pgvector or an embedding API instead, replace
`rank()`; stage 2 (the detect-overlaps playbook) does not change.
"""
import math
import re
from collections import Counter

_STOP = set("a an and the to of in for if on by is are so be it its that this with as at or from before "
            "we should use our can will lets let them they their into inside so don have has not per "
            "build make new tool idea app across during each all any more most".split())

# Words that mean the same thing in an IT/ops idea box -> one canonical token.
_SYNONYMS = {
    "reserve": "book", "reservation": "book", "booking": "book", "schedul": "book", "calendar": "book",
    "lock": "book", "claim": "book",
    "server": "env", "environment": "env", "env": "env", "staging": "env", "sandbox": "env",
    "container": "env", "instance": "env", "lower": "env",
    "tester": "test", "testing": "test", "qa": "test", "regression": "test",
    "deploy": "deploy", "deployment": "deploy", "release": "deploy",
    "clash": "conflict", "collision": "conflict", "overwrite": "conflict", "conflict": "conflict",
    "idle": "idle", "teardown": "idle", "spin": "idle",
    "slack": "chat", "teams": "chat", "chatbot": "chat", "bot": "chat",
    "automate": "auto", "automated": "auto", "automatic": "auto", "automatically": "auto", "auto": "auto",
    "developer": "dev", "engineer": "dev",
    "pii": "privacy", "sanitization": "privacy", "sanitize": "privacy", "mask": "privacy", "gdpr": "privacy",
    "invoice": "billing", "invoicing": "billing", "billing": "billing",
    "leave": "leave", "ooo": "leave", "holiday": "leave", "vacation": "leave",
}


def _stem(w: str) -> str:
    for suf in ("ations", "ation", "ments", "ment", "ings", "ing", "ers", "er", "ies", "es", "ed", "s"):
        if w.endswith(suf) and len(w) - len(suf) >= 4:
            w = w[: -len(suf)]
            if suf == "ies":
                w += "y"
            break
    return w


def _norm(w: str) -> str:
    if w in _SYNONYMS:
        return _SYNONYMS[w]
    s = _stem(w)
    if s in _SYNONYMS:
        return _SYNONYMS[s]
    for prefix, canon in (("schedul", "book"), ("automat", "auto"), ("deploy", "deploy")):
        if s.startswith(prefix):
            return canon
    return s


def _tokens(text: str) -> list[str]:
    words = re.findall(r"[a-z]+", text.lower())
    return [_norm(w) for w in words if w not in _STOP and (len(w) > 2 or w in _SYNONYMS)]


def idea_text(i: dict) -> str:
    # Title counted twice: it is the densest statement of what the idea is.
    t = i.get("title", "") or ""
    return f"{t} {t} {i.get('description', '') or ''} {i.get('expected_impact', '') or ''}"


_TITLE_FILLER = {"ai", "powered", "based", "assisted", "review", "reviewer", "optimiz", "system", "platform"}
_TITLE_DOMAINS = {"database", "databas", "sql", "schema"}


def title_overlap(first: str, second: str) -> bool:
    def topics(title):
        tokens = set(_tokens(title)) - _TITLE_FILLER
        if re.search(r"\b(sql|databases?|schemas?)\b", title, re.IGNORECASE) or tokens & _TITLE_DOMAINS:
            tokens = (tokens - _TITLE_DOMAINS) | {"database-workflow"}
        return tokens

    left, right = topics(first), topics(second)
    shared = left & right
    return "database-workflow" in shared or len(shared) >= 2


def _tfidf(tokens: list[str], idf: dict) -> dict:
    tf = Counter(tokens)
    return {w: (1 + math.log(c)) * idf.get(w, 1.0) for w, c in tf.items()}


def _cos(a: dict, b: dict) -> float:
    dot = sum(v * b.get(k, 0.0) for k, v in a.items())
    den = math.sqrt(sum(v * v for v in a.values())) * math.sqrt(sum(v * v for v in b.values()))
    return dot / den if den else 0.0


def rank(query_text: str, corpus: list[dict], k: int = 3, exclude_id: str | None = None,
         min_score: float = 0.0) -> list[dict]:
    docs = [i for i in corpus if i["id"] != exclude_id]
    q_tok = _tokens(query_text)
    d_tok = [_tokens(idea_text(i)) for i in docs]
    n = len(docs) + 1
    df = Counter(w for toks in [q_tok, *d_tok] for w in set(toks))
    idf = {w: 1.0 + math.log(n / c) for w, c in df.items()}   # smoothed; rare shared words count more
    q = _tfidf(q_tok, idf)
    scored = [(round(_cos(q, _tfidf(t, idf)), 3), i) for t, i in zip(d_tok, docs)]
    scored = [s for s in scored if s[0] > min_score]
    scored.sort(key=lambda s: s[0], reverse=True)
    return [{**i, "similarity": s} for s, i in scored[:k]]