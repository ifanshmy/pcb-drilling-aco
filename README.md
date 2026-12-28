# PCB drilling with ACO, PSO and GA

Can one machine drill 480 printed circuit boards in 120 minutes?

**Website:** https://ifanshmy.github.io/pcb-drilling-aco/

| Route | Travel per board | 480 boards | On time? |
|---|---|---|---|
| Nearest neighbour (baseline) | 1044.19 mm | 127.69 min | No |
| ACO, seed 4 (recommended) | 794.85 mm | 114.39 min | Yes |
| GA, best of 10 | 836.15 mm | 116.59 min | Yes |
| PSO, best of 10 | 923.66 mm | 121.26 min | No |

Each method was run 10 times (seeds 1-10) with exactly 3000 route evaluations per trial. All 10 ACO trials were on time, compared with 4 for GA and 0 for PSO.

## Run the program

```
pip install matplotlib numpy
python pcb_drilling.py            # tests, 30 trials, tables and graphs
python pcb_drilling.py animate    # drilling animation
python pcb_drilling.py tune       # comparison of settings
python exact_check.py             # shortest possible route
```

## Files

- `index.html`: the finished website in one file, which also works offline
- `KKMM4843_Report.pdf`: the report
- `pcb_drilling.py`, `exact_check.py`: the Python code
- `results/`: trial records and graphs
- `simulation_source/`: source code of the 3D simulation (Three.js)

## Use of AI

Generative AI (Claude, Anthropic) was used to write most of the Python program, the 3D simulation, the website and the draft of the report.

Coursework for KKMM4843 Artificial Intelligence in Manufacturing, Universiti Kebangsaan Malaysia.
