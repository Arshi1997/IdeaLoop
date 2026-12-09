"""IdeaLoop setup check: confirms config, keys, code, playbooks and the model agree.

Run from the folder that contains your package:
    python -m <your_package>.check_setup            # offline checks + one tiny model call
    python -m <your_package>.check_setup --offline  # skip all network calls
    python -m <your_package>.check_setup --all      # also ping every provider whose key is set

Exit code 0 = all good, 1 = something failed.
"""
import argparse
import importlib
import importlib.util
import inspect
import json
import math
import sys
import time

from . import config

# Name of the module that defines make_model() and PLAYBOOKS (agent.py -> "agent").
AGENT_MODULE = "agent"

PROVIDER_PACKAGES = {           # provider -> pip packages its Agno model needs
    "gemini": ["google.genai"],
    "groq": ["groq"],
    "ollama": ["ollama"],
}
PROVIDER_KEYS = {"gemini": "GEMINI_API_KEY", "groq": "GROQ_API_KEY", "ollama": None}

results = []


def check(name, ok, detail=""):
    results.append((name, ok, detail))
    mark = {True: "PASS", False: "FAIL", None: "WARN"}[ok]
    print(f"[{mark}] {name}" + (f" - {detail}" if detail else ""))


def has_package(mod):
    try:
        return importlib.util.find_spec(mod) is not None
    except ModuleNotFoundError:
        return False


# ------------------------------------------------------------------ 1. config
def check_config():
    print("\n== Config ==")
    providers = set(config._DEFAULT_MODELS)
    check("Active provider is known", config.PROVIDER in providers,
          f"PROVIDER={config.PROVIDER!r}, known={sorted(providers)}")
    check("Model ID set", bool(config.MODEL_ID), f"MODEL_ID={config.MODEL_ID!r}")

    missing_pkg_map = providers - set(PROVIDER_PACKAGES)
    check("Every provider in config is known to this check", not missing_pkg_map,
          f"unknown here: {sorted(missing_pkg_map)}" if missing_pkg_map else "")

    key_name = PROVIDER_KEYS.get(config.PROVIDER)
    if key_name:
        check(f"{key_name} set for active provider", bool(getattr(config, key_name, None)))

    w = config.WEIGHTS
    total = sum(w.values())
    check("Rubric weights sum to 1.0", math.isclose(total, 1.0, abs_tol=1e-6), f"sum={total:.4f}")
    check("Rubric weights all positive", all(v > 0 for v in w.values()))

    if config.PROVIDER == "gemini":
        check("Gemini thinking level valid", config.GEMINI_THINKING_LEVEL in {"minimal", "low", "medium", "high"},
              f"{config.GEMINI_THINKING_LEVEL!r}")


# ------------------------------------------------------------------ 2. evals
def check_evals():
    print("\n== Eval set ==")
    path = config.HERE / "evals" / "eval_set.json"
    if not path.exists():
        check("evals/eval_set.json exists", None, f"not found at {path}")
        return
    try:
        data = json.loads(path.read_text())
    except Exception as e:
        check("evals/eval_set.json is valid JSON", False, str(e))
        return
    weights = data.get("weights") if isinstance(data, dict) else None
    if weights is None:
        check("Eval set weights match config", None, "no top-level 'weights' key in eval_set.json; check by hand")
        return
    diff = {k: (config.WEIGHTS.get(k), weights.get(k)) for k in set(config.WEIGHTS) | set(weights)
            if not math.isclose(config.WEIGHTS.get(k, -1), weights.get(k, -2), abs_tol=1e-6)}
    check("Eval set weights match config", not diff,
          "mismatch (config, evals): " + json.dumps(diff) if diff else "")


# ------------------------------------------------------------------ 3. code + packages
def check_code():
    print("\n== Code and packages ==")
    try:
        agent_mod = importlib.import_module(f"{__package__}.{AGENT_MODULE}")
    except Exception as e:
        check(f"{AGENT_MODULE}.py imports", False, f"{type(e).__name__}: {e}")
        return None
    check(f"{AGENT_MODULE}.py imports", True)

    src = inspect.getsource(agent_mod.make_model)
    for p in sorted(config._DEFAULT_MODELS):
        if p == "gemini":   # Gemini is the final fallback, no `if` branch needed
            ok = "agno.models.google" in src
        else:
            ok = f'"{p}"' in src or f"'{p}'" in src
        check(f"make_model() handles '{p}'", ok)
    check("make_model() has no leftover Claude/Anthropic code", "anthropic" not in src.lower())

    for p, pkgs in PROVIDER_PACKAGES.items():
        if p not in config._DEFAULT_MODELS:
            continue
        missing = [m for m in pkgs if not has_package(m)]
        required = p == config.PROVIDER
        if missing:
            check(f"Packages for '{p}' installed", False if required else None,
                  f"missing {missing}" + ("" if required else " (not the active provider)"))
        else:
            check(f"Packages for '{p}' installed", True)

    try:
        model = agent_mod.make_model()
        check("make_model() builds a model", True, f"{type(model).__name__}(id={getattr(model, 'id', '?')!r})")
    except Exception as e:
        check("make_model() builds a model", False, f"{type(e).__name__}: {e}")
    return agent_mod


# ------------------------------------------------------------------ 4. playbooks
def check_playbooks(agent_mod):
    print("\n== Playbooks ==")
    if agent_mod is None:
        check("Playbooks", None, "skipped: agent module did not import")
        return
    from .schemas import SCHEMAS
    from .tools import TOOLS

    names = agent_mod.PLAYBOOKS.get_skill_names()
    check("Playbooks found", bool(names), f"{len(names)}: {sorted(names)}")
    for name in sorted(names):
        pb = agent_mod.PLAYBOOKS.get_skill(name)
        meta = pb.metadata or {}
        problems = []
        if meta.get("output_schema") not in SCHEMAS:
            problems.append(f"output_schema {meta.get('output_schema')!r} not in SCHEMAS")
        unknown = set(pb.allowed_tools or []) - set(TOOLS)
        if unknown:
            problems.append(f"unknown tools {sorted(unknown)}")
        if not meta.get("version"):
            problems.append("no version in metadata")
        if not problems:
            status = True
        elif problems == ["no version in metadata"]:
            status = None
        else:
            status = False
        check(f"Playbook '{name}'", status, "; ".join(problems))


# ------------------------------------------------------------------ 5. live model
def ping(provider, model_id):
    """One tiny structured call to the provider. Returns (ok, detail)."""
    from pydantic import BaseModel
    from agno.agent import Agent

    class Pong(BaseModel):
        ok: bool
        word: str

    if provider == "gemini":
        from agno.models.google import Gemini
        model = Gemini(id=model_id, api_key=config.GEMINI_API_KEY, temperature=0)
    elif provider == "groq":
        from agno.models.groq import Groq
        model = Groq(id=model_id, api_key=getattr(config, "GROQ_API_KEY", None), temperature=0)
    elif provider == "ollama":
        from agno.models.ollama import Ollama
        model = Ollama(id=model_id)
    else:
        return False, f"no ping for provider {provider!r}"

    agent = Agent(model=model, output_schema=Pong, telemetry=False,
                  instructions=['Reply with ok=true and word="pong".'])
    t = time.time()
    run = agent.run("ping")
    secs = time.time() - t
    out = run.content
    if isinstance(out, Pong) and out.ok:
        return True, f"structured output OK in {secs:.1f}s"
    return False, f"unexpected output ({run.status}): {str(out)[:200]}"


def check_live(all_providers):
    print("\n== Live model call ==")
    targets = [config.PROVIDER]
    if all_providers:
        for p in config._DEFAULT_MODELS:
            key = PROVIDER_KEYS.get(p)
            if p != config.PROVIDER and (key is None or getattr(config, key, None)):
                targets.append(p)
    for p in targets:
        model_id = config.MODEL_ID if p == config.PROVIDER else config._DEFAULT_MODELS[p]
        try:
            ok, detail = ping(p, model_id)
        except Exception as e:
            ok, detail = False, f"{type(e).__name__}: {str(e)[:300]}"
        check(f"{p} / {model_id} responds", ok, detail)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--offline", action="store_true", help="skip network calls")
    ap.add_argument("--all", action="store_true", help="ping every provider whose key is set")
    args = ap.parse_args()

    print(f"IdeaLoop setup check  (provider={config.PROVIDER}, model={config.MODEL_ID})")
    check_config()
    check_evals()
    agent_mod = check_code()
    check_playbooks(agent_mod)
    if not args.offline:
        check_live(args.all)

    fails = [r for r in results if r[1] is False]
    warns = [r for r in results if r[1] is None]
    print(f"\n{len(results) - len(fails) - len(warns)} passed, {len(warns)} warnings, {len(fails)} failed")
    sys.exit(1 if fails else 0)


if __name__ == "__main__":
    main()