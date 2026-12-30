<p align="center"><a href="https://ifanshmy.github.io/pcb-drilling-aco/"><img src="images/hero.jpg" width="100%" alt="3D drilling machine with the question: can one machine drill 480 boards in two hours?"></a></p>

<h3 align="center">Yes, with the ACO route: 114.39 min, 5.61 min early</h3>

<p align="center"><a href="https://ifanshmy.github.io/pcb-drilling-aco/"><b>Open the 3D website</b></a> &nbsp;·&nbsp; <a href="KKMM4843_Report.pdf"><b>Read the report</b></a> &nbsp;·&nbsp; <a href="pcb_drilling.py"><b>See the code</b></a></p>

## Four routes, one board

<img src="images/race.gif" width="100%" alt="Four machines drill the same board. ACO finishes first.">

| | Travel per board | 480 boards | Trials on time |
|---|---:|---:|---:|
| 🥇 **ACO**, seed 4 | **794.85 mm** | **114.39 min** ✅ | **10 / 10** |
| 🥈 GA, seed 10 | 836.15 mm | 116.59 min ✅ | 4 / 10 |
| 🥉 PSO, seed 7 | 923.66 mm | 121.26 min ❌ | 0 / 10 |
| Factory rule (nearest hole) | 1044.19 mm | 127.69 min ❌ | – |

**23.88% less travel. 13.30 minutes saved.**

## How each method searches

| ACO: ants follow pheromone | PSO: sort the numbers | GA: mix two parents |
|:---:|:---:|:---:|
| <img src="images/aco.jpg" alt="Bright pheromone lines on the board"> | <img src="images/pso.jpg" alt="Numbered tiles on a line from low to high"> | <img src="images/ga.jpg" alt="Two parent routes and their child"> |

## Before and after

<img src="results/routes.png" width="100%" alt="Factory route with crossings beside the ACO route without crossings">

## ACO is the most reliable

Ten trials per method, 3000 routes each.

<img src="images/convergence.jpg" width="100%" alt="ACO drops below the 900 mm limit first and ends at 795.64 mm">

## After two hours

<img src="images/shift.jpg" width="100%" alt="The factory rule finishes 451 boards. ACO finishes all 480.">

## The limit: handling time

At 6 s of handling per board, even ACO is 2.39 min late. Keep it at **5.70 s or less**.

<img src="images/handling.jpg" width="100%" alt="With 6 seconds of handling, one board takes more than 15 seconds">

## Run it

```
pip install matplotlib numpy
python pcb_drilling.py
```

<details>
<summary>More commands and files</summary>

```
python pcb_drilling.py animate    # drilling animation
python pcb_drilling.py tune       # comparison of settings
python exact_check.py             # shortest possible route
```

- `results/`: trial records and graphs
- `simulation_source/`: source code of the 3D simulation (Three.js)
- `index.html`: the website in one file, works offline

</details>

---

<sub>Generative AI (Claude, Anthropic) was used to write most of the Python program, the 3D simulation, the website and the draft of the report. Coursework for KKMM4843 Artificial Intelligence in Manufacturing, Universiti Kebangsaan Malaysia.</sub>
