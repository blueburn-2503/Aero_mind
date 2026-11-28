"""Persistent single-algorithm experiment lab for educational airport AI.

Each run executes ONE selected algorithm and stores its authentic result in
SQLite. For annealing, the deterministic CSP feasible starting schedule is a
required input; baseline creation time is reported separately.
"""
from __future__ import annotations
import hashlib
import json
import os
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from time import perf_counter
from uuid import uuid4

from .data import AIRPORTS, SCENARIOS, make_network
from .search import search
from .itinerary import itinerary
from .operations import (
    LEVELS, RUNWAYS, build_graph, make_traffic, taxi_search,
    solve_gate_csp, anneal_schedule, valid_plan, _plan_cost,make_backtracking_challenge,
)

DEFAULT_DB = Path(__file__).resolve().parent.parent / 'experiments' / 'runs.sqlite3'
ALGORITHMS = {'route': ('ucs', 'astar', 'greedy'),
              'taxi': ('ucs', 'astar', 'greedy'),
              'schedule': ('csp', 'anneal')}
LABELS = {'ucs': 'Uniform Cost Search', 'astar': 'A* Search',
          'greedy': 'Greedy Best-First', 'csp': 'CSP Backtracking',
          'anneal': 'Simulated Annealing'}


def _db_path() -> Path:
    return Path(os.environ.get('AEROMIND_EXPERIMENT_DB', str(DEFAULT_DB)))


def _connect():
    path = _db_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(path, timeout=15)
    connection.row_factory = sqlite3.Row
    connection.execute('''CREATE TABLE IF NOT EXISTS experiment_runs (
       id TEXT PRIMARY KEY, created_at TEXT NOT NULL, scenario_key TEXT NOT NULL,
       domain TEXT NOT NULL, algorithm TEXT NOT NULL, context_json TEXT NOT NULL,
       metrics_json TEXT NOT NULL, result_json TEXT NOT NULL
    )''')
    connection.execute('CREATE INDEX IF NOT EXISTS idx_scenario_time ON experiment_runs (scenario_key, created_at)')
    return connection


def context_for(params: dict):
    domain = params.get('domain', 'taxi')
    algorithm = params.get('algorithm', 'astar')
    if domain not in ALGORITHMS or algorithm not in ALGORITHMS[domain]:
        raise ValueError('Algorithm is not applicable to the selected experiment domain')
    if domain == 'route':
        start = str(params.get('start', 'MAA')).upper()
        goal = str(params.get('goal', 'DXB')).upper()
        weather = str(params.get('weather', 'clear'))
        if start not in AIRPORTS or goal not in AIRPORTS: raise ValueError('Unknown airport')
        if weather not in SCENARIOS: raise ValueError('Unknown weather scenario')
        closures = sorted(set(params.get('closed_corridors') or []))
        make_network(weather, closures)  # validates closure identifiers
        via=[str(x).upper() for x in params.get('via',[]) if x]
        if len(via)>3 or any(x not in AIRPORTS for x in via):raise ValueError('Unknown or excess connection airports')
        if len(set([start,*via,goal]))!=2+len(via):raise ValueError('Repeated airport in itinerary')
        context = {'domain': domain, 'start': start, 'goal': goal,'via':via,
                   'weather': weather, 'closed_corridors': closures}
    elif domain == 'taxi':
        level = str(params.get('level', 'busy'))
        if level not in LEVELS: raise ValueError('Unknown traffic difficulty')
        start = str(params.get('start', 'EXIT_09L'))
        goal = str(params.get('goal', 'G01'))
        graph = build_graph(LEVELS[level]['gates'])
        if start not in graph['nodes'] or goal not in graph['nodes']:
            raise ValueError('Unknown taxi start or destination in this difficulty')
        context = {'domain': domain, 'level': level, 'start': start, 'goal': goal}
    else:
        level = str(params.get('level', 'busy'))
        seed = int(params.get('seed', 42))
        runway_closed = params.get('runway_closed') or None
        if level not in LEVELS: raise ValueError('Unknown traffic difficulty')
        if not 0 <= seed <= 100000: raise ValueError('Seed outside supported range')
        if runway_closed not in (None, '09L', '09R'): raise ValueError('Unknown runway closure')
        context = {'domain': domain, 'level': level, 'seed': seed, 'runway_closed': runway_closed,'challenge':bool(params.get('challenge',False))}
    # Deliberately exclude algorithm, number of annealing iterations, and time.
    # These describe a RUN, not the problem instance being compared.
    canonical = json.dumps(context, sort_keys=True, separators=(',', ':'))
    key = hashlib.sha256(canonical.encode()).hexdigest()[:20]
    return context, key


def _summarize_row(row):
    return {'id': row['id'], 'created_at': row['created_at'],
            'scenario_key': row['scenario_key'], 'domain': row['domain'],
            'algorithm': row['algorithm'], 'label': LABELS[row['algorithm']],
            'context': json.loads(row['context_json']), 'metrics': json.loads(row['metrics_json'])}


def list_runs(scenario_key=None, limit=100):
    with _connect() as c:
        if scenario_key:
            rows = c.execute('SELECT * FROM experiment_runs WHERE scenario_key=? ORDER BY created_at DESC, rowid DESC LIMIT ?',
                             (scenario_key, limit)).fetchall()
        else:
            rows = c.execute('SELECT * FROM experiment_runs ORDER BY created_at DESC, rowid DESC LIMIT ?', (limit,)).fetchall()
    return [_summarize_row(row) for row in rows]


def get_run(run_id):
    with _connect() as c:
        row = c.execute('SELECT * FROM experiment_runs WHERE id=?', (run_id,)).fetchone()
    if not row: return None
    return {**_summarize_row(row), 'result': json.loads(row['result_json'])}


def delete_run(run_id):
    with _connect() as c:
        cursor = c.execute('DELETE FROM experiment_runs WHERE id=?', (run_id,))
    return bool(cursor.rowcount)


def run_experiment(params: dict):
    context, key = context_for(params)
    method = params['algorithm']
    domain = context['domain']
    if domain == 'route':
        result = itinerary(context['start'], context['goal'], context['weather'], method,
                           context.get('via',()), context['closed_corridors'])
        # The network is deterministic background geometry, not a hidden extra search.
        result['network'] = make_network(context['weather'], context['closed_corridors'])
        metrics = {'complete': result['found'], 'cost': result['cost'],
                   'expanded': result['expanded'], 'generated': result['generated'],
                   'peak_frontier': result['peak_frontier'], 'time_ms': result['time_ms'],
                   'path_length': len(result['path'])}
    elif domain == 'taxi':
        graph = build_graph(LEVELS[context['level']]['gates'])
        result = taxi_search(graph, context['start'], context['goal'], method)
        metrics = {'complete': result['complete'], 'cost': result['cost'],
                   'expanded': result['expanded'], 'generated': None,
                   'peak_frontier': result['peak_frontier'], 'time_ms': result['time_ms'],
                   'path_length': len(result['path'])}
    else:
        level, seed = context['level'], context['seed']
        graph = build_graph(LEVELS[level]['gates'])
        flights = make_traffic(level, seed)
        gates=graph['gates']
        if context.get('challenge'):
            flights,gates=make_backtracking_challenge(graph)
        runways = [r['id'] for r in RUNWAYS if r['id'] != context['runway_closed']]
        csp = solve_gate_csp(flights, gates, runways, graph)
        base = _plan_cost(csp['assignment'], flights, graph) if csp['solved'] else None
        if method == 'csp':
            result = {'solved': csp['solved'], 'assignment': csp['assignment'],
                      'trace': csp['trace'], 'flights': flights, 'gates': gates,
                      'runways': runways, 'reason': csp['reason']}
            metrics = {'complete': csp['solved'], 'objective': base,
                       'expanded': csp['expanded'], 'rejections': csp['rejections'],
                       'backtracks': csp['backtracks'], 'peak_depth': csp['peak_depth'],
                       'pruned_by_reason':csp.get('pruned_by_reason',{}),
                       'time_ms': csp['time_ms'], 'assigned': len(csp['assignment'])}
        else:
            iterations = int(params.get('iterations', 350))
            if not 30 <= iterations <= 2000: raise ValueError('Iterations must be 30–2000')
            if not csp['solved']:
                result = {'solved': False, 'reason': csp['reason'], 'trace': csp['trace'],
                          'flights': flights, 'gates': gates, 'runways': runways}
                metrics = {'complete': False, 'objective': None, 'baseline_objective': None,
                           'time_ms': csp['time_ms'], 'baseline_csp_ms': csp['time_ms'],
                           'iterations': 0, 'accepted': 0, 'feasible_moves': 0, 'improvements': 0}
            else:
                anneal = anneal_schedule(flights, gates, runways, graph,
                                         csp['assignment'], iterations, seed)
                result = {'solved': True, **anneal, 'flights': flights,
                          'gates': graph['gates'], 'runways': runways,
                          'baseline_assignment': csp['assignment'],
                          'baseline_csp_ms': csp['time_ms'],
                          'constraint_valid': valid_plan(anneal['assignment'], flights, gates, runways)}
                metrics = {'complete': True, 'objective': anneal['objective'],
                           'baseline_objective': anneal['initial_objective'],
                           'time_ms': anneal['time_ms'], 'baseline_csp_ms': csp['time_ms'],
                           'iterations': anneal['iterations'], 'accepted': anneal['accepted'],
                           'feasible_moves': anneal['feasible_moves'], 'improvements': anneal['improvements'],
                           'constraint_valid': result['constraint_valid']}
    run_id = str(uuid4())
    created_at = datetime.now(timezone.utc).isoformat(timespec='seconds')
    with _connect() as c:
        c.execute('''INSERT INTO experiment_runs
            (id, created_at, scenario_key, domain, algorithm, context_json, metrics_json, result_json)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)''',
            (run_id, created_at, key, domain, method,
             json.dumps(context), json.dumps(metrics), json.dumps(result)))
    return {'id': run_id, 'created_at': created_at, 'scenario_key': key,
            'domain': domain, 'algorithm': method, 'label': LABELS[method],
            'context': context, 'metrics': metrics, 'result': result}
