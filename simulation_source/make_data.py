"""Collect the numbers for the 3D simulation from the saved results, so the video matches the report."""
import json, statistics, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))
import pcb_drilling as p

trials = p.load_trials()
routes = [{"key": "Baseline", "name": "Factory rule", "detail": "Always drill the nearest hole next", "route": p.nearest_neighbour()}]
for key, name in (("ACO", "Ant Colony Optimisation"), ("PSO", "Particle Swarm Optimisation"), ("GA", "Genetic Algorithm")):
    best = p.best_trial(trials, key)
    routes.append({"key": key, "name": name, "detail": f"Best of 10 runs: seed {best['seed']}", "route": best["route"]})
for r in routes:
    r["length"] = p.route_length(r["route"])

evaluations = [1, *range(10, 3001, 10)]
curves = {}
for method, (run, settings) in p.METHODS.items():
    histories = [run(seed, settings).history for seed in p.SEEDS]
    curves[method] = [round(statistics.fmean(h[e - 1] for h in histories), 2) for e in evaluations]

data = {
    "points": [p.POINTS[i] for i in range(21)], "routes": routes, "evaluations": evaluations, "curves": curves,
    "onTime": {m: sum(t["on_time"] == "True" for t in trials if t["method"] == m) for m in p.METHODS},
    "speed": p.SPEED, "drill": p.DRILL_TIME, "handling": p.HANDLING_TIME, "boards": p.BOARDS, "deadline": p.DEADLINE,
}
Path(sys.argv[1]).write_text(json.dumps(data))
print({r["key"]: round(r["length"], 2) for r in routes}, data["onTime"], {m: c[-1] for m, c in curves.items()})
